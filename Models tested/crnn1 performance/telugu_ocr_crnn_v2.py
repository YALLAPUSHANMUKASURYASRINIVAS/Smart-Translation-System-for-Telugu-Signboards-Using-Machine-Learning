# ============================================================
#  Telugu OCR — CRNN + CTC  |  Google Colab Ready
#  Improvements: BatchNorm, grad clipping, LR scheduler,
#  AMP fix, error handling, seeds, clean functions,
#  FIXED: complete CHARS with matras, virama, vattulu support
# ============================================================

# ── Cell 1: Install dependencies ────────────────────────────
# !pip install editdistance opencv-python-headless -q

# ── Cell 2: Imports ─────────────────────────────────────────
import os
import random
import numpy as np
import cv2
import torch
import torch.nn as nn
import torch.optim as optim
import editdistance
from pathlib import Path
from torch.utils.data import Dataset, DataLoader, random_split

# ── Cell 3: Reproducibility ─────────────────────────────────
SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)
torch.cuda.manual_seed_all(SEED)
torch.backends.cudnn.benchmark = True  # T4 optimisation

# ============================================================
#  CONFIG  — edit paths here only
# ============================================================
BASE = Path("/content/drive/MyDrive/mini project datsets")

DATASETS = [
    {
        "image_folder": BASE / "newdataset/content/output_images_new",
        "label_file":   BASE / "newdataset/content/labelsneww.txt",
    },
    {
        "image_folder": BASE / "ajay dataset/train (1)/train/images",
        "label_file":   BASE / "ajay dataset/train (1)/train/train_gt.txt",
    },
    {
        "image_folder": BASE / "ajay dataset/test (1)/test/images",
        "label_file":   BASE / "ajay dataset/test (1)/test/test_gt.txt",
    },
]

IMG_HEIGHT  = 32
IMG_WIDTH   = 128
BATCH_SIZE  = 16
EPOCHS      = 30
LR          = 1e-3
TRAIN_SPLIT = 0.8
CLIP_NORM   = 5.0
DEVICE      = "cuda" if torch.cuda.is_available() else "cpu"
SAVE_PATH   = "crnn_telugu_best.pth"

print(f"Using device: {DEVICE}")

# ============================================================
#  VOCABULARY
#  FIXED:
#    - Removed duplicate ధ
#    - Removed క్ష (conjunct — handled by క + ్ + ష automatically)
#    - Added vowel signs / matras (ా ి ీ ు ూ ృ ె ే ై ొ ో ౌ)
#    - Added virama ్ (U+0C4D) — enables ALL vattulu/conjuncts
#    - Added Telugu digits ౦–౯
# ============================================================
class Vocabulary:
    """Maps Telugu characters ↔ integer indices."""

    CHARS = (
        # Independent vowels
        "అఆఇఈఉఊఎఏఐఒఓఔ"
        # Consonants (duplicate ధ removed, క్ష removed)
        "కఖగఘచఛజఝటఠడఢతథదధనపఫబభమయరలవశషసహళ"
        # Vowel signs / matras — attach to consonants (కా, కి, కీ ...)
        # Without these, all matras were silently dropped during encoding!
        "ాిీుూృెేైొోౌ"
        # Virama (్) — joins consonants into conjuncts (క్+క = క్క vattu)
        # This single codepoint covers ALL consonant vattulu shapes
        "్"
        # Diacritics
        "ంఃఁ"
        # Telugu digits
        "౦౧౨౩౪౫౬౭౮౯"
        # Space
        " "
    )

    def __init__(self):
        # Deduplicate while preserving order, in case of accidental repeats
        seen = set()
        unique_chars = []
        for c in self.CHARS:
            if c not in seen:
                seen.add(c)
                unique_chars.append(c)

        self.char_to_idx = {c: i + 1 for i, c in enumerate(unique_chars)}
        self.char_to_idx["blank"] = 0
        self.idx_to_char = {i: c for c, i in self.char_to_idx.items()}

    def encode(self, text: str) -> list[int]:
        return [self.char_to_idx[c] for c in text if c in self.char_to_idx]

    def decode(self, indices: list[int]) -> str:
        return "".join(self.idx_to_char.get(i, "") for i in indices if i != 0)

    def __len__(self) -> int:
        return len(self.char_to_idx)


vocab = Vocabulary()
print(f"Vocabulary size: {len(vocab)} characters")


# ── Audit helper: run this to check your label files cover CHARS ──
def audit_charset(datasets: list[dict], vocabulary: Vocabulary):
    """Prints any characters in label files that are missing from CHARS."""
    all_chars = set()
    for ds in datasets:
        label_file = Path(ds["label_file"])
        if not label_file.exists():
            continue
        with open(label_file, "r", encoding="utf-8") as f:
            for line in f:
                parts = line.strip().split(" ", 1)
                if len(parts) == 2:
                    all_chars.update(parts[1])

    missing = all_chars - set(vocabulary.CHARS)
    print(f"Total unique chars in data : {len(all_chars)}")
    print(f"Chars covered by vocabulary: {len(vocabulary.CHARS)}")
    if missing:
        print(f"⚠️  Missing from CHARS ({len(missing)}): {missing}")
        print("   Add these to Vocabulary.CHARS to avoid silent drops!")
    else:
        print("✅ All dataset characters are covered by CHARS.")

# Uncomment to run after mounting Drive:
# audit_charset(DATASETS, vocab)

# ============================================================
#  DATASET
# ============================================================
class MultiFolderDataset(Dataset):
    """Loads images + labels from multiple folder/label-file pairs."""

    def __init__(self, datasets: list[dict], vocabulary: Vocabulary):
        self.vocab   = vocabulary
        self.samples = []
        missing      = 0

        for ds in datasets:
            folder     = Path(ds["image_folder"])
            label_file = Path(ds["label_file"])

            if not label_file.exists():
                print(f"[WARN] Label file not found: {label_file}")
                continue

            with open(label_file, "r", encoding="utf-8") as f:
                for line in f:
                    parts = line.strip().split(" ", 1)
                    if len(parts) != 2:
                        continue
                    filename, text = parts
                    img_path = folder / filename
                    if img_path.exists():
                        self.samples.append((str(img_path), text))
                    else:
                        missing += 1

        print(f"Loaded {len(self.samples)} samples ({missing} missing files skipped).")

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int):
        img_path, text = self.samples[idx]

        img = cv2.imread(img_path, cv2.IMREAD_GRAYSCALE)
        if img is None:
            raise FileNotFoundError(f"Cannot read image: {img_path}")

        img = cv2.resize(img, (IMG_WIDTH, IMG_HEIGHT))
        img = img.astype(np.float32) / 255.0
        img = np.expand_dims(img, axis=0)  # (1, H, W)

        image_tensor = torch.from_numpy(img)
        label_tensor = torch.tensor(self.vocab.encode(text), dtype=torch.long)
        return image_tensor, label_tensor


def collate_fn(batch):
    """Pad labels and stack images for CTC loss."""
    images, labels, label_lengths = [], [], []
    for img, label in batch:
        images.append(img)
        labels.append(label)
        label_lengths.append(len(label))
    return torch.stack(images), torch.cat(labels), label_lengths

# ============================================================
#  MODEL  — CRNN with BatchNorm
# ============================================================
class CRNN(nn.Module):
    """
    Convolutional Recurrent Neural Network for sequence recognition.
    CNN backbone → Bidirectional LSTM → FC → CTC decode
    """

    def __init__(self, num_classes: int):
        super().__init__()

        def conv_block(in_ch, out_ch, pool=None):
            layers = [
                nn.Conv2d(in_ch, out_ch, kernel_size=3, padding=1),
                nn.BatchNorm2d(out_ch),
                nn.ReLU(inplace=True),
            ]
            if pool:
                layers.append(nn.MaxPool2d(*pool))
            return layers

        self.cnn = nn.Sequential(
            *conv_block(1,   64,  pool=((2, 2),)),
            *conv_block(64,  128, pool=((2, 2),)),
            *conv_block(128, 256),
            *conv_block(256, 256, pool=((2, 1),)),
            *conv_block(256, 512),
            *conv_block(512, 512, pool=((2, 1),)),
        )

        self.rnn = nn.LSTM(
            input_size=512 * 2,
            hidden_size=256,
            num_layers=2,
            bidirectional=True,
            batch_first=False,
        )

        self.fc = nn.Linear(512, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.cnn(x)             # (B, C, H, W)
        b, c, h, w = x.size()
        x = x.view(b, c * h, w)    # (B, C*H, W)
        x = x.permute(2, 0, 1)     # (W, B, C*H) → time-first for LSTM
        x, _ = self.rnn(x)         # (W, B, 512)
        x = self.fc(x)             # (W, B, num_classes)
        return x

# ============================================================
#  METRICS
# ============================================================
def calculate_cer(
    preds: torch.Tensor,
    labels: torch.Tensor,
    label_lengths: list[int],
) -> float:
    """
    Character Error Rate via edit distance.

    Args:
        preds:         (T, B, num_classes) logits
        labels:        flat concatenated target indices
        label_lengths: per-sample label lengths
    Returns:
        CER as a float in [0, 1]
    """
    total_dist  = 0
    total_chars = 0
    start       = 0

    for i, length in enumerate(label_lengths):
        target = labels[start : start + length].cpu().numpy()
        start += length

        raw_pred = preds[:, i].argmax(dim=1).cpu().numpy()

        # CTC collapse: remove blanks and repeated tokens
        pred_decoded = []
        prev = -1
        for p in raw_pred:
            if p != prev and p != 0:
                pred_decoded.append(p)
            prev = p

        total_dist  += editdistance.eval(pred_decoded, target.tolist())
        total_chars += len(target)

    return total_dist / total_chars if total_chars > 0 else 0.0

# ============================================================
#  TRAIN / VALIDATE FUNCTIONS
# ============================================================
def train_one_epoch(
    model, loader, optimizer, criterion, scaler, device
) -> tuple[float, float]:
    model.train()
    total_loss = 0.0
    total_cer  = 0.0

    for images, labels, label_lengths in loader:
        images = images.to(device, non_blocking=True)
        labels = labels.to(device, non_blocking=True)

        optimizer.zero_grad()

        with torch.amp.autocast("cuda"):
            outputs = model(images)                   # (T, B, C)
            input_lengths = torch.full(
                (outputs.size(1),),
                outputs.size(0),
                dtype=torch.long,
                device=device,
            )
            label_lengths_t = torch.as_tensor(
                label_lengths, dtype=torch.long, device=device
            )
            loss = criterion(
                outputs.log_softmax(dim=2),
                labels,
                input_lengths,
                label_lengths_t,
            )

        scaler.scale(loss).backward()
        scaler.unscale_(optimizer)
        torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=CLIP_NORM)
        scaler.step(optimizer)
        scaler.update()

        total_loss += loss.item()
        total_cer  += calculate_cer(outputs.detach(), labels, label_lengths)

    n = len(loader)
    return total_loss / n, total_cer / n


@torch.no_grad()
def validate(model, loader, criterion, device) -> tuple[float, float]:
    model.eval()
    total_loss = 0.0
    total_cer  = 0.0

    for images, labels, label_lengths in loader:
        images = images.to(device, non_blocking=True)
        labels = labels.to(device, non_blocking=True)

        outputs = model(images)
        input_lengths = torch.full(
            (outputs.size(1),),
            outputs.size(0),
            dtype=torch.long,
            device=device,
        )
        label_lengths_t = torch.as_tensor(
            label_lengths, dtype=torch.long, device=device
        )
        loss = criterion(
            outputs.log_softmax(dim=2),
            labels,
            input_lengths,
            label_lengths_t,
        )

        total_loss += loss.item()
        total_cer  += calculate_cer(outputs, labels, label_lengths)

    n = len(loader)
    return total_loss / n, total_cer / n

# ============================================================
#  DATA LOADERS
# ============================================================
dataset    = MultiFolderDataset(DATASETS, vocab)
train_size = int(TRAIN_SPLIT * len(dataset))
val_size   = len(dataset) - train_size
train_ds, val_ds = random_split(dataset, [train_size, val_size])

train_loader = DataLoader(
    train_ds, batch_size=BATCH_SIZE, shuffle=True,
    collate_fn=collate_fn, num_workers=2, pin_memory=True,
)
val_loader = DataLoader(
    val_ds, batch_size=BATCH_SIZE, shuffle=False,
    collate_fn=collate_fn, num_workers=2, pin_memory=True,
)

# ============================================================
#  MODEL, LOSS, OPTIMIZER, SCHEDULER
# ============================================================
model     = CRNN(num_classes=len(vocab)).to(DEVICE)
criterion = nn.CTCLoss(blank=0, zero_infinity=True)
optimizer = optim.Adam(model.parameters(), lr=LR)
scheduler = optim.lr_scheduler.ReduceLROnPlateau(
    optimizer, mode="min", patience=3, factor=0.5, verbose=True
)
scaler = torch.amp.GradScaler("cuda")

print(f"Model parameters: {sum(p.numel() for p in model.parameters()):,}")

# ============================================================
#  TRAINING LOOP
# ============================================================
best_val_loss = float("inf")

for epoch in range(1, EPOCHS + 1):
    train_loss, train_cer = train_one_epoch(
        model, train_loader, optimizer, criterion, scaler, DEVICE
    )
    val_loss, val_cer = validate(model, val_loader, criterion, DEVICE)

    scheduler.step(val_loss)

    print(
        f"\nEpoch {epoch:>3}/{EPOCHS}"
        f"  |  Train Loss: {train_loss:.4f}  Train CER: {train_cer:.4f}"
        f"  |  Val Loss: {val_loss:.4f}  Val CER: {val_cer:.4f}"
        f"  |  LR: {optimizer.param_groups[0]['lr']:.2e}"
    )

    if val_loss < best_val_loss:
        best_val_loss = val_loss
        torch.save(model.state_dict(), SAVE_PATH)
        print(f"  ✅ Best model saved → {SAVE_PATH}")

print("\n🏁 Training complete!")
