import { useState } from "react";

const categories = [
  {
    id: "readability",
    label: "Readability",
    icon: "👁",
    score: 72,
    color: "#f59e0b",
    issues: [
      {
        severity: "warn",
        title: "Inline CNN layers are hard to scan",
        description: "All Conv2d layers are crammed on single lines. Splitting each layer onto its own line greatly improves readability.",
        before: `nn.Conv2d(1,64,3,padding=1), nn.ReLU(), nn.MaxPool2d(2,2),`,
        after: `nn.Conv2d(in_channels=1, out_channels=64, kernel_size=3, padding=1),\nnn.ReLU(inplace=True),\nnn.MaxPool2d(kernel_size=2, stride=2),`,
      },
      {
        severity: "warn",
        title: "forward() variables lack spacing",
        description: "b,c,h,w = x.size() and x.permute(2,0,1) miss spaces after commas — inconsistent with PEP 8.",
        before: `b,c,h,w = x.size()\nx = x.permute(2,0,1)`,
        after: `b, c, h, w = x.size()\nx = x.permute(2, 0, 1)`,
      },
      {
        severity: "info",
        title: "Validation block indentation is misaligned",
        description: "The VALIDATION comment block is dedented to column 0 while its code is inside the epoch loop — visually confusing.",
        before: `    train_cer += ...\n\n    ############\n# VALIDATION\n############\n\n    model.eval()`,
        after: `    train_cer += ...\n\n    ############\n    # VALIDATION\n    ############\n\n    model.eval()`,
      },
      {
        severity: "info",
        title: "Magic numbers without names",
        description: "Values like 0.8 (train split), 0.001 (lr), 512*2 (LSTM input) should be named constants.",
        before: `train_size = int(0.8 * len(dataset))`,
        after: `TRAIN_SPLIT = 0.8\ntrain_size = int(TRAIN_SPLIT * len(dataset))`,
      },
    ],
  },
  {
    id: "performance",
    label: "Performance",
    icon: "⚡",
    score: 65,
    color: "#ef4444",
    issues: [
      {
        severity: "error",
        title: "Deprecated AMP API",
        description: "torch.cuda.amp.autocast() and GradScaler() are deprecated in PyTorch 2.x. Use torch.amp.autocast('cuda') and torch.amp.GradScaler().",
        before: `with torch.cuda.amp.autocast():\n    ...\nscaler = torch.cuda.amp.GradScaler()`,
        after: `with torch.amp.autocast('cuda'):\n    ...\nscaler = torch.amp.GradScaler('cuda')`,
      },
      {
        severity: "error",
        title: "No gradient clipping",
        description: "LSTM training is prone to exploding gradients. Add clip_grad_norm_ before scaler.step().",
        before: `scaler.scale(loss).backward()\nscaler.step(optimizer)`,
        after: `scaler.scale(loss).backward()\nscaler.unscale_(optimizer)\ntorch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=5.0)\nscaler.step(optimizer)`,
      },
      {
        severity: "error",
        title: "No learning rate scheduler",
        description: "A flat LR of 0.001 for the entire training run is suboptimal. ReduceLROnPlateau or CosineAnnealingLR can significantly improve convergence.",
        before: `optimizer = optim.Adam(model.parameters(), lr=0.001)`,
        after: `optimizer = optim.Adam(model.parameters(), lr=0.001)\nscheduler = optim.lr_scheduler.ReduceLROnPlateau(\n    optimizer, mode='min', patience=3, factor=0.5\n)`,
      },
      {
        severity: "warn",
        title: "torch.tensor() inside training loop",
        description: "torch.tensor(label_lengths).to(DEVICE) is called every batch. Pre-computing or using torch.as_tensor() is faster.",
        before: `torch.tensor(label_lengths).to(DEVICE)`,
        after: `torch.as_tensor(label_lengths, dtype=torch.long, device=DEVICE)`,
      },
      {
        severity: "warn",
        title: "No Batch Normalization in CNN",
        description: "Adding BatchNorm2d after each Conv2d speeds up training, stabilizes gradients, and often improves accuracy.",
        before: `nn.Conv2d(1,64,3,padding=1), nn.ReLU(),`,
        after: `nn.Conv2d(1, 64, 3, padding=1),\nnn.BatchNorm2d(64),\nnn.ReLU(inplace=True),`,
      },
      {
        severity: "info",
        title: "CER computed on raw logits without detach",
        description: "calculate_cer() is called with the full computation graph attached. Use outputs.detach() to avoid unnecessary memory overhead.",
        before: `train_cer += calculate_cer(outputs, labels, label_lengths)`,
        after: `train_cer += calculate_cer(outputs.detach(), labels, label_lengths)`,
      },
    ],
  },
  {
    id: "consistency",
    label: "Consistency",
    icon: "🔁",
    score: 78,
    color: "#8b5cf6",
    issues: [
      {
        severity: "warn",
        title: "Inconsistent spacing in Conv2d args",
        description: "Some Conv2d calls use spaces (padding=1) while the argument list has no spaces between positional args.",
        before: `nn.Conv2d(1,64,3,padding=1)  # no spaces\nnn.Conv2d(256,512,3,padding=1)  # same issue`,
        after: `nn.Conv2d(1, 64, kernel_size=3, padding=1)\nnn.Conv2d(256, 512, kernel_size=3, padding=1)`,
      },
      {
        severity: "warn",
        title: "Emoji comments mixed with plain comments",
        description: "Some comments use 🔥 emoji (# 🔥 Reduced) while others are plain. Pick one style and stick with it.",
        before: `BATCH_SIZE = 16   # 🔥 Reduced for memory\nEPOCHS = 1        # 🔥 Reduced`,
        after: `BATCH_SIZE = 16  # Reduced for T4 memory constraints\nEPOCHS = 1       # Set low for initial run`,
      },
      {
        severity: "info",
        title: "Section banners have unequal widths",
        description: "Some banners are 44 hashes, others 43 — minor but noticeable in a professionally shared notebook.",
        before: `############################################\n# CONFIG\n############################################\n\n###########################################\n# TELUGU CHARSET`,
        after: `# ==================== CONFIG ====================\n\n# ================== TELUGU CHARSET ==============`,
      },
    ],
  },
  {
    id: "bestpractices",
    label: "Best Practices",
    icon: "✅",
    score: 60,
    color: "#10b981",
    issues: [
      {
        severity: "error",
        title: "Hardcoded Google Drive paths",
        description: "Absolute Colab paths make the code non-portable. Use a config dict or argparse so paths can be changed in one place without hunting through the file.",
        before: `"image_folder": "/content/drive/MyDrive/mini project datsets/newdataset/..."`,
        after: `BASE_DIR = Path(os.environ.get("DATA_ROOT", "/content/drive/MyDrive"))\nimage_folder = BASE_DIR / "newdataset/content/output_images_new"`,
      },
      {
        severity: "error",
        title: "No error handling in __getitem__",
        description: "cv2.imread() returns None for corrupt/missing images. This will silently crash during training with a cryptic error.",
        before: `img = cv2.imread(img_path, cv2.IMREAD_GRAYSCALE)\nimg = cv2.resize(img, (IMG_WIDTH, IMG_HEIGHT))`,
        after: `img = cv2.imread(img_path, cv2.IMREAD_GRAYSCALE)\nif img is None:\n    raise FileNotFoundError(f"Could not read image: {img_path}")\nimg = cv2.resize(img, (IMG_WIDTH, IMG_HEIGHT))`,
      },
      {
        severity: "error",
        title: "Global charset and mappings",
        description: "CHARS, char_to_idx, idx_to_char are module-level globals shared across dataset and model. Wrap in a Vocabulary class for encapsulation and testability.",
        before: `CHARS = "అఆఇ..."\nchar_to_idx = {char: i+1 ...}\nidx_to_char = {i: char ...}`,
        after: `class Vocabulary:\n    def __init__(self, chars: str):\n        self.chars = chars\n        self.char_to_idx = {c: i+1 for i, c in enumerate(chars)}\n        self.char_to_idx["blank"] = 0\n        self.idx_to_char = {i: c for c, i in self.char_to_idx.items()}`,
      },
      {
        severity: "warn",
        title: "No reproducibility seed",
        description: "Without seeding random, torch, numpy, and CUDA, results won't be reproducible across runs.",
        before: `# (nothing before dataset split)`,
        after: `SEED = 42\nrandom.seed(SEED)\nnp.random.seed(SEED)\ntorch.manual_seed(SEED)\ntorch.cuda.manual_seed_all(SEED)`,
      },
      {
        severity: "warn",
        title: "Training loop not wrapped in a function",
        description: "Script-level training loops make testing and reuse harder. Wrap in train() / validate() functions.",
        before: `for epoch in range(EPOCHS):\n    model.train()\n    for images, labels, ... in train_loader:`,
        after: `def train_one_epoch(model, loader, optimizer, criterion, scaler, device):\n    model.train()\n    for images, labels, label_lengths in loader:\n        ...`,
      },
      {
        severity: "info",
        title: "Missing type hints and docstrings",
        description: "Functions like calculate_cer() and collate_fn() have no docstrings or type annotations — makes collaboration harder.",
        before: `def calculate_cer(preds, labels, label_lengths):`,
        after: `def calculate_cer(\n    preds: torch.Tensor,\n    labels: torch.Tensor,\n    label_lengths: list[int]\n) -> float:\n    \"\"\"Compute Character Error Rate using edit distance.\"\"\"`,
      },
    ],
  },
];

const severityMeta = {
  error: { label: "Critical", bg: "#fef2f2", border: "#fca5a5", dot: "#ef4444", text: "#991b1b" },
  warn:  { label: "Improve",  bg: "#fffbeb", border: "#fcd34d", dot: "#f59e0b", text: "#92400e" },
  info:  { label: "Polish",   bg: "#f0fdf4", border: "#86efac", dot: "#10b981", text: "#065f46" },
};

function ScoreRing({ score, color, size = 72 }) {
  const r = (size - 10) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={8} />
      <circle
        cx={size/2} cy={size/2} r={r} fill="none"
        stroke={color} strokeWidth={8}
        strokeDasharray={`${dash} ${circ - dash}`}
        strokeLinecap="round"
        style={{ transition: "stroke-dasharray 0.8s ease" }}
      />
      <text
        x={size/2} y={size/2 + 6}
        textAnchor="middle"
        style={{ transform: "rotate(90deg)", transformOrigin: `${size/2}px ${size/2}px`, fontSize: 18, fontWeight: 700, fill: color, fontFamily: "monospace" }}
      >
        {score}
      </text>
    </svg>
  );
}

function CodeBlock({ code }) {
  return (
    <pre style={{
      background: "#0f172a", color: "#e2e8f0", borderRadius: 8,
      padding: "12px 16px", fontSize: 12, overflowX: "auto",
      fontFamily: "'Fira Code', monospace", lineHeight: 1.7, margin: 0,
      whiteSpace: "pre-wrap", wordBreak: "break-word"
    }}>{code}</pre>
  );
}

function IssueCard({ issue }) {
  const [open, setOpen] = useState(false);
  const meta = severityMeta[issue.severity];
  return (
    <div style={{
      border: `1.5px solid ${meta.border}`, borderRadius: 10,
      background: meta.bg, marginBottom: 10, overflow: "hidden",
      transition: "box-shadow 0.2s"
    }}>
      <div
        onClick={() => setOpen(o => !o)}
        style={{ padding: "12px 16px", cursor: "pointer", display: "flex", alignItems: "center", gap: 10 }}
      >
        <span style={{ width: 10, height: 10, borderRadius: "50%", background: meta.dot, flexShrink: 0 }} />
        <span style={{ flex: 1, fontWeight: 600, fontSize: 14, color: "#1e293b" }}>{issue.title}</span>
        <span style={{
          fontSize: 11, fontWeight: 700, color: meta.text,
          background: meta.border, borderRadius: 4, padding: "2px 7px", flexShrink: 0
        }}>{meta.label}</span>
        <span style={{ color: "#94a3b8", fontSize: 18, lineHeight: 1 }}>{open ? "▲" : "▼"}</span>
      </div>
      {open && (
        <div style={{ padding: "0 16px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
          <p style={{ margin: 0, fontSize: 13, color: "#475569", lineHeight: 1.6 }}>{issue.description}</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#ef4444", marginBottom: 4, letterSpacing: 1 }}>BEFORE</div>
              <CodeBlock code={issue.before} />
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#10b981", marginBottom: 4, letterSpacing: 1 }}>AFTER</div>
              <CodeBlock code={issue.after} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [active, setActive] = useState("readability");
  const cat = categories.find(c => c.id === active);
  const overall = Math.round(categories.reduce((s, c) => s + c.score, 0) / categories.length);

  const allIssues = categories.flatMap(c => c.issues);
  const critCount = allIssues.filter(i => i.severity === "error").length;
  const warnCount = allIssues.filter(i => i.severity === "warn").length;
  const infoCount = allIssues.filter(i => i.severity === "info").length;

  return (
    <div style={{
      fontFamily: "'Segoe UI', sans-serif", background: "#f8fafc",
      minHeight: "100vh", padding: "32px 20px", maxWidth: 900, margin: "0 auto"
    }}>
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontSize: 13, color: "#64748b", fontWeight: 600, letterSpacing: 2, marginBottom: 4 }}>CODE REVIEW</div>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0f172a" }}>Telugu OCR — CRNN Training Script</h1>
        <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 14 }}>Python · PyTorch · 16 issues found across 4 dimensions</p>
      </div>

      {/* Summary row */}
      <div style={{
        display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr",
        gap: 14, marginBottom: 28
      }}>
        <div style={{
          background: "#fff", borderRadius: 14, padding: "18px 20px",
          border: "1.5px solid #e2e8f0", gridColumn: "span 1",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center"
        }}>
          <ScoreRing score={overall} color="#3b82f6" size={80} />
          <div style={{ fontSize: 13, color: "#64748b", marginTop: 8, fontWeight: 600 }}>Overall Score</div>
        </div>
        {[
          { label: "Critical", count: critCount, color: "#ef4444", bg: "#fef2f2" },
          { label: "Improve", count: warnCount, color: "#f59e0b", bg: "#fffbeb" },
          { label: "Polish", count: infoCount, color: "#10b981", bg: "#f0fdf4" },
        ].map(s => (
          <div key={s.label} style={{
            background: s.bg, borderRadius: 14, padding: "18px 20px",
            border: `1.5px solid ${s.color}30`,
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center"
          }}>
            <div style={{ fontSize: 38, fontWeight: 800, color: s.color }}>{s.count}</div>
            <div style={{ fontSize: 13, color: s.color, fontWeight: 700 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Tab nav */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        {categories.map(c => (
          <button
            key={c.id}
            onClick={() => setActive(c.id)}
            style={{
              padding: "9px 18px", borderRadius: 9, border: "none", cursor: "pointer",
              fontWeight: 700, fontSize: 14, transition: "all 0.18s",
              background: active === c.id ? c.color : "#fff",
              color: active === c.id ? "#fff" : "#64748b",
              boxShadow: active === c.id ? `0 4px 14px ${c.color}44` : "0 1px 3px #0001",
              display: "flex", alignItems: "center", gap: 7
            }}
          >
            <span>{c.icon}</span>
            <span>{c.label}</span>
            <span style={{
              background: active === c.id ? "rgba(255,255,255,0.3)" : "#f1f5f9",
              borderRadius: 99, padding: "1px 8px", fontSize: 12
            }}>{c.score}</span>
          </button>
        ))}
      </div>

      {/* Active category */}
      <div style={{ background: "#fff", borderRadius: 16, padding: 24, border: "1.5px solid #e2e8f0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20 }}>
          <ScoreRing score={cat.score} color={cat.color} size={64} />
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#0f172a" }}>
              {cat.icon} {cat.label}
            </h2>
            <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13 }}>
              {cat.issues.length} issue{cat.issues.length !== 1 ? "s" : ""} · click any card to expand
            </p>
          </div>
        </div>
        <div>
          {cat.issues.map((issue, i) => <IssueCard key={i} issue={issue} />)}
        </div>
      </div>

      {/* Footer */}
      <div style={{ marginTop: 20, textAlign: "center", fontSize: 12, color: "#94a3b8" }}>
        Click any issue card to see before/after code suggestions
      </div>
    </div>
  );
}
