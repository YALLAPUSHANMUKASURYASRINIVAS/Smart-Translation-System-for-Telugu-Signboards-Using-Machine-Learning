import streamlit as st
import torch
import torch.nn as nn
import numpy as np
import cv2
import json
from safetensors.torch import load_file
from PIL import Image

# =========================
# DEVICE
# =========================
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

IMG_HEIGHT = 32
IMG_WIDTH = 128

# =========================
# FILE PATHS
# =========================
MODEL_PATH = r"D:\ra\mini project\models\appp\sample1\telugu_ocr_model\content\telugu_donut_export\model1\model.safetensors"

TOKENIZER_PATH = r"D:\ra\mini project\models\appp\sample1\telugu_ocr_model\content\telugu_donut_export\processor1\tokenizer.json"


# =========================
# CRNN MODEL
# =========================
class CRNN(nn.Module):

    def __init__(self, num_classes):
        super().__init__()

        self.cnn = nn.Sequential(

            nn.Conv2d(1,64,3,1,1),
            nn.BatchNorm2d(64),
            nn.ReLU(),
            nn.MaxPool2d(2,2),

            nn.Conv2d(64,128,3,1,1),
            nn.BatchNorm2d(128),
            nn.ReLU(),
            nn.MaxPool2d(2,2),

            nn.Conv2d(128,256,3,1,1),
            nn.BatchNorm2d(256),
            nn.ReLU(),

            nn.Conv2d(256,256,3,1,1),
            nn.BatchNorm2d(256),
            nn.ReLU(),
            nn.MaxPool2d((2,1)),

            nn.Conv2d(256,512,3,1,1),
            nn.BatchNorm2d(512),
            nn.ReLU(),

            nn.Conv2d(512,512,3,1,1),
            nn.BatchNorm2d(512),
            nn.ReLU(),
            nn.MaxPool2d((2,1))
        )

        self.rnn = nn.LSTM(
            512*2,
            256,
            num_layers=2,
            bidirectional=True
        )

        self.fc = nn.Linear(512, num_classes)


    def forward(self,x):

        x = self.cnn(x)

        b,c,h,w = x.size()

        x = x.view(b,c*h,w).permute(2,0,1)

        x,_ = self.rnn(x)

        x = self.fc(x)

        return x


# =========================
# LOAD MODEL
# =========================
@st.cache_resource
def load_model():

    vocab = json.load(open(TOKENIZER_PATH,encoding="utf-8"))

    idx_to_char = {int(v):k for k,v in vocab.items()}

    num_classes = len(vocab)

    model = CRNN(num_classes)

    state_dict = load_file(MODEL_PATH)

    model.load_state_dict(state_dict)

    model.to(DEVICE)

    model.eval()

    return model, idx_to_char


model, idx_to_char = load_model()


# =========================
# CTC DECODE
# =========================
def decode(pred):

    prev = -1
    output = []

    for p in pred:

        if p != prev and p != 0:
            output.append(idx_to_char.get(p,""))

        prev = p

    return "".join(output)


# =========================
# IMAGE PREPROCESS
# =========================
def preprocess(image):

    image = cv2.resize(image,(IMG_WIDTH,IMG_HEIGHT))

    image = image.astype(np.float32)/255.0

    image = np.expand_dims(image,0)
    image = np.expand_dims(image,0)

    return torch.tensor(image).to(DEVICE)


# =========================
# STREAMLIT UI
# =========================
st.title("📜 Telugu OCR (CRNN Model)")

uploaded_file = st.file_uploader(
    "Upload Image",
    type=["png","jpg","jpeg"]
)

if uploaded_file:

    image = Image.open(uploaded_file).convert("L")

    st.image(image,caption="Uploaded Image")

    img = np.array(image)

    img_tensor = preprocess(img)

    with torch.no_grad():

        out = model(img_tensor)

    pred = out.argmax(2).squeeze().cpu().numpy()

    text = decode(pred)

    st.subheader("Extracted Text")

    if text.strip() == "":
        st.warning("⚠ No text detected")
    else:
        st.success(text)