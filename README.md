# Smart Translation System for Telugu Sign Boards Using Machine Learning

An AI-powered system that recognizes **Telugu text from signboard images**, translates the extracted text into a user-selected language, and converts the translated text into speech.

The project is designed to help **non-Telugu speakers, tourists, migrants, and visually impaired users** understand Telugu signboards in Telangana and Andhra Pradesh. The complete pipeline consists of **Image Input → Image Preprocessing → OCR → Translation → Text-to-Speech**, integrated through a FastAPI backend and Flutter mobile application.

---

## 👥 Team

| Name                       | Roll Number |
| -------------------------- | ----------- |
| M. Panvi Preetham          | 23241A05W1  |
| Y. Shanmuka Surya Srinivas | 23241A05Y5  |
| V. Ajay                    | 23241A05Y1  |
| K. Sri Sai Nandh           | 23241A05V7  |

**Institution:** Gokaraju Rangaraju Institute of Engineering and Technology (Autonomous), Hyderabad

**Guide:** Dr. N. Krishna Chythanya, Associate Professor, Department of CSE.

---

## 🎯 Project Objective

The main objective is to develop an intelligent translation system that can:

1. Capture or upload a Telugu signboard image.
2. Preprocess the image for OCR.
3. Extract Telugu text using a deep-learning OCR model.
4. Translate the extracted text into the user's preferred language.
5. Convert the translated text into speech.
6. Provide the complete result through a mobile application.

---

## 🔄 System Workflow

```text
┌─────────────────┐
│  Signboard      │
│     Image       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Image Input    │
│ Camera / Gallery│
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Preprocessing   │
│ Grayscale       │
│ Resize 128×32   │
│ Normalize       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│      OCR        │
│ CRNN / Donut /  │
│      TrOCR      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   Translation   │
│ NLLB-200 /      │
│ Google Translate│
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Text-to-Speech  │
│      gTTS       │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Translated Text │
│      + Audio    │
└─────────────────┘
```

---

## ✨ Key Features

* 📷 **Camera-based signboard capture**
* 🖼️ **Gallery image selection**
* 🔤 **Telugu OCR**
* 🤖 **Deep-learning based text recognition**
* 🌐 **Multi-language translation**
* 📴 **Offline translation support**
* 🔊 **Text-to-Speech conversion**
* 📱 **Flutter Android application**
* ⚡ **FastAPI REST backend**
* ☁️ **Render deployment**
* 🧠 **Multiple OCR models evaluated**

---

## 🧠 OCR Models

Three OCR architectures were trained and evaluated using the Telugu signboard dataset:

### 1. CRNN

**CRNN = CNN + BiLSTM + CTC**

The CNN extracts visual features, the BiLSTM processes the text sequence, and CTC loss enables character sequence learning without requiring individual character bounding boxes.

CRNN was selected for deployment because it achieved the best reported performance.

### 2. Donut OCR

Donut is an OCR-free Vision Encoder-Decoder Transformer that directly processes document images and generates text.

### 3. TrOCR

TrOCR uses a Vision Transformer encoder and Transformer decoder architecture and was fine-tuned on the Telugu dataset.

---

## 📊 OCR Model Comparison

| Model     | Architecture                       | Result                                                                    |
| --------- | ---------------------------------- | ------------------------------------------------------------------------- |
| **CRNN**  | CNN + BiLSTM + CTC                 | **CER ~0.0046–0.0049, Character Accuracy ~99.5%, Sequence Accuracy ~97%** |
| Donut OCR | Vision Transformer Encoder-Decoder | Stable training but higher real-world error                               |
| TrOCR     | ViT Encoder + Transformer Decoder  | Moderate performance; not selected for deployment                         |

The project documentation reports approximately **99.5% character accuracy** and **97% sequence accuracy** for the deployed CRNN model.

---

## 🖼️ Image Preprocessing

Before OCR, every input image is normalized using the following pipeline:

```text
Input Image
     ↓
Convert to Grayscale
     ↓
Resize to 128 × 32
     ↓
Normalize Pixel Values
0–255 → 0–1
     ↓
Add Channel Dimension
     ↓
Add Batch Dimension
     ↓
OCR Model
```

The CRNN model uses single-channel grayscale images with a fixed input size of **32 × 128 (height × width)**.

---

## 🌐 Translation

The system supports multiple target languages, including:

* English
* Hindi
* Tamil
* Kannada
* Malayalam
* Marathi
* Bengali
* Gujarati
* Punjabi

Two translation approaches are implemented:

### Online Translation

Uses **Google Translate through `deep-translator`**.

### Offline Translation

Uses **Meta's NLLB-200 multilingual model** through Hugging Face Transformers.

The system can automatically detect the source language using `langdetect`. The offline NLLB-200 translator is attempted first, with Google Translate available as a fallback.

---

## 🔊 Text-to-Speech

The translated text is converted into speech using **Google Text-to-Speech (gTTS)**.

The generated audio can be:

* Played directly in the Streamlit application.
* Returned by the FastAPI `/tts` endpoint.
* Downloaded and played in the Flutter application.

This provides an accessibility feature for users who may have difficulty reading the translated text.

---

## ⚙️ Technology Stack

| Layer              | Technologies                                |
| ------------------ | ------------------------------------------- |
| Programming        | Python, Dart                                |
| OCR                | PyTorch, CRNN, Donut OCR, TrOCR, EasyOCR    |
| Deep Learning      | CNN, BiLSTM, CTC, Transformers              |
| Image Processing   | OpenCV, Pillow, NumPy                       |
| Translation        | deep-translator, Google Translate, NLLB-200 |
| Language Detection | langdetect                                  |
| Text-to-Speech     | gTTS                                        |
| Backend            | FastAPI, Uvicorn                            |
| Frontend           | Flutter                                     |
| Prototype          | Streamlit                                   |
| Deployment         | Render                                      |
| Model Framework    | Hugging Face Transformers                   |

The documented technology stack includes PyTorch, Hugging Face Transformers, OpenCV, Pillow, NumPy, deep-translator, NLLB-200, gTTS, FastAPI, Streamlit, and Flutter.

---

## 🏗️ Architecture

```text
                    USER
                      │
                      ▼
             ┌─────────────────┐
             │  Flutter App    │
             │ Camera / Gallery│
             └────────┬────────┘
                      │
                      │ HTTP Request
                      ▼
             ┌─────────────────┐
             │    FastAPI      │
             │    Backend      │
             └────────┬────────┘
                      │
          ┌───────────┴───────────┐
          ▼                       ▼
 ┌─────────────────┐      ┌─────────────────┐
 │   Telugu OCR    │      │   Translation   │
 │     CRNN        │      │ NLLB / Google   │
 │   / EasyOCR     │      │    Translate    │
 └────────┬────────┘      └────────┬────────┘
          │                        │
          └───────────┬────────────┘
                      ▼
             ┌─────────────────┐
             │      gTTS       │
             │ Text-to-Speech  │
             └────────┬────────┘
                      │
                      ▼
             ┌─────────────────┐
             │ Text + Translation│
             │     + Audio     │
             └─────────────────┘
```

The FastAPI backend exposes `/ocr-translate` and `/tts` endpoints and connects the OCR, translation, and speech components.

---

## 📱 Application

Two interfaces were developed:

### Streamlit Prototype

The Streamlit application provides:

* Image upload
* Camera OCR
* CRNN-based OCR
* Online translation
* Offline translation
* Text-to-Speech
* Chat-style interface

### Flutter Mobile Application

The Flutter application provides:

* Camera capture
* Gallery selection
* Backend API integration
* OCR result display
* Translation result display
* Audio playback

The Flutter application communicates with the FastAPI backend through HTTP requests.

---

## 🔌 API Endpoints

### OCR + Translation

```http
POST /ocr-translate
```

Accepts an uploaded image and target language.

Example:

```text
Input:
Telugu Signboard Image
Target Language: English

Output:
{
    "ocr_text": "...",
    "translated": "..."
}
```

### Text-to-Speech

```http
POST /tts
```

Converts translated text into an audio response.

The documented FastAPI backend provides these two endpoints.

---

## ☁️ Deployment

The backend is configured for deployment on **Render**.

```text
Backend: FastAPI
Server: Uvicorn
Platform: Render
Environment: Python 3.11
```

The documented deployment configuration uses:

```bash
pip install -r requirements.txt
```

and starts the service with:

```bash
uvicorn main:app --host 0.0.0.0 --port $PORT
```

A persistent disk is configured for model files.

---

## 📂 Project Structure

A recommended repository structure is:

```text
SMART-TRANSLATION-SYSTEM-USING-ML/
│
├── Android App/
│   ├── android/
│   ├── lib/
│   ├── pubspec.yaml
│   └── ...
│
├── Web/
│   ├── main.py
│   ├── appnew.py
│   ├── appnewoffline.py
│   ├── requirements.txt
│   └── render.yaml
│
├── Models tested/
│   ├── CRNN/
│   ├── Donut/
│   ├── TrOCR/
│   └── ...
│
├── DOCUMENTS/
│   ├── Project Documentation
│   └── Reports
│
├── .gitignore
└── README.md
```

---

## 🚀 Future Scope

Potential improvements include:

* Improved recognition for complex and low-quality signboards
* More Telugu datasets for training
* Real-time camera OCR
* Improved offline translation
* Support for additional Indian languages
* Better handling of multiple text regions
* Improved mobile UI/UX
* Faster model inference on mobile and edge devices

---

## 👨‍💻 Contributors

**M. Panvi Preetham**
**Y. Shanmuka Surya Srinivas**
**V. Ajay**
**K. Sri Sai Nandh**

---

## 🎓 Academic Project

Developed as an academic project at:

**Gokaraju Rangaraju Institute of Engineering and Technology (Autonomous), Hyderabad**

**Department of Computer Science and Engineering**

**Project:** Smart Translation System for Telugu Sign Boards Using Machine Learning
