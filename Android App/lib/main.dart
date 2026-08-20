import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:http/http.dart' as http;
import 'package:audioplayers/audioplayers.dart';

const String API = "https://ocr-f3a7.onrender.com";

void main() {
  runApp(const OCRApp());
}

class OCRApp extends StatelessWidget {
  const OCRApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: "Telugu OCR Translator",
      theme: ThemeData(
        brightness: Brightness.dark,
        colorSchemeSeed: Colors.deepPurple,
        useMaterial3: true,
      ),
      home: const HomeScreen(),
    );
  }
}

// ─────────────────────────────────────────────
// STATES
// ─────────────────────────────────────────────
enum AppState { idle, wakingServer, processing, done, error }

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Uint8List? _imageBytes;
  String _ocr = "";
  String _translated = "";
  AppState _state = AppState.idle;
  String _errorMsg = "";
  String _statusMsg = "";

  // History
  final List<Map<String, String>> _history = [];

  final picker = ImagePicker();
  final player = AudioPlayer();

  String lang = "en";
  final langs = {
    "English": "en",
    "Hindi": "hi",
    "Telugu": "te",
    "Tamil": "ta",
    "Kannada": "kn",
    "Spanish": "es",
    "French": "fr",
  };

  // ─── Wake Server ───────────────────────────
  Future<bool> _wakeServer() async {
    setState(() {
      _state = AppState.wakingServer;
      _statusMsg = "Waking up server...";
    });

    for (int attempt = 1; attempt <= 3; attempt++) {
      try {
        final res = await http
            .get(Uri.parse(API))
            .timeout(const Duration(seconds: 20));
        if (res.statusCode == 200) {
          final data = jsonDecode(res.body);
          final craftReady = data["craft_model"] == true;
          final engReady = data["english_model"] == true;

          if (!craftReady || !engReady) {
            setState(() => _statusMsg =
                "Server is up but models missing. Check your Drive links.");
            return false;
          }
          return true;
        }
      } catch (_) {
        setState(() => _statusMsg = "Attempt $attempt/3 — server sleeping...");
        await Future.delayed(const Duration(seconds: 5));
      }
    }
    return false;
  }

  // ─── Pick Image ────────────────────────────
  Future<void> pickImage(ImageSource source) async {
    final picked = await picker.pickImage(source: source, imageQuality: 85);
    if (picked == null) return;
    final bytes = await picked.readAsBytes();
    setState(() {
      _imageBytes = bytes;
      _ocr = "";
      _translated = "";
      _errorMsg = "";
    });
    await runOCR();
  }

  // ─── OCR ───────────────────────────────────
  Future<void> runOCR() async {
    if (_imageBytes == null) return;

    final serverOk = await _wakeServer();
    if (!serverOk) {
      setState(() {
        _state = AppState.error;
        _errorMsg = "Server unavailable. Try again in a moment.";
      });
      return;
    }

    setState(() {
      _state = AppState.processing;
      _statusMsg = "Running OCR...";
    });

    try {
      final uri = Uri.parse("$API/ocr-translate?target_language=$lang");
      final request = http.MultipartRequest("POST", uri);
      request.files.add(http.MultipartFile.fromBytes(
        "file",
        _imageBytes!,
        filename: "image.jpg",
      ));

      final streamed = await request.send().timeout(const Duration(seconds: 90));
      final response = await http.Response.fromStream(streamed);

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final ocr = data["ocr_text"] ?? "";
        final translated = data["translated"] ?? "";

        setState(() {
          _ocr = ocr;
          _translated = translated;
          _state = AppState.done;
          _statusMsg = "";
        });

        // Save to history
        if (ocr.isNotEmpty) {
          _history.insert(0, {
            "ocr": ocr,
            "translated": translated,
            "lang": lang,
          });
          if (_history.length > 20) _history.removeLast();
        }
      } else {
        setState(() {
          _state = AppState.error;
          _errorMsg = "Server error ${response.statusCode}: ${response.body}";
        });
      }
    } catch (e) {
      setState(() {
        _state = AppState.error;
        _errorMsg = "Request failed: $e";
      });
    }
  }

  // ─── TTS ───────────────────────────────────
  Future<void> playTTS(String text) async {
    if (text.isEmpty) return;
    try {
      final res = await http.post(
        Uri.parse("$API/tts"),
        headers: {"Content-Type": "application/json"},
        body: jsonEncode({"text": text, "target_language": lang}),
      );
      if (res.statusCode == 200) {
        await player.play(BytesSource(res.bodyBytes));
      } else {
        _showSnack("TTS failed: ${res.statusCode}");
      }
    } catch (e) {
      _showSnack("TTS error: $e");
    }
  }

  void _showSnack(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(msg), behavior: SnackBarBehavior.floating),
    );
  }

  void _copyText(String text) {
    Clipboard.setData(ClipboardData(text: text));
    _showSnack("Copied to clipboard");
  }

  void _showHistory() {
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF1A1A2E),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => _historySheet(),
    );
  }

  // ─── BUILD ─────────────────────────────────
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            colors: [Color(0xFF0F0F1A), Color(0xFF1A0A3E)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
        ),
        child: SafeArea(
          child: Column(
            children: [
              _buildHeader(),
              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    children: [
                      _buildImageBox(),
                      const SizedBox(height: 16),
                      _buildButtons(),
                      const SizedBox(height: 14),
                      _buildLanguagePicker(),
                      const SizedBox(height: 20),
                      _buildStatusArea(),
                      if (_state == AppState.done) ...[
                        if (_ocr.isNotEmpty)
                          _buildResultCard(
                            "📄 OCR Text",
                            _ocr,
                            Colors.purpleAccent,
                          ),
                        if (_translated.isNotEmpty)
                          _buildResultCard(
                            "🌍 Translation",
                            _translated,
                            Colors.greenAccent,
                            showTTS: true,
                          ),
                      ],
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  // ─── HEADER ────────────────────────────────
  Widget _buildHeader() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        children: [
          const Icon(Icons.translate, color: Colors.purpleAccent, size: 26),
          const SizedBox(width: 10),
          const Expanded(
            child: Text(
              "Telugu OCR Translator",
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
          ),
          IconButton(
            icon: const Icon(Icons.history, color: Colors.white70),
            onPressed: _history.isEmpty ? null : _showHistory,
            tooltip: "History",
          ),
        ],
      ),
    );
  }

  // ─── IMAGE BOX ─────────────────────────────
  Widget _buildImageBox() {
    return GestureDetector(
      onTap: () => pickImage(ImageSource.gallery),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 300),
        height: 220,
        width: double.infinity,
        decoration: BoxDecoration(
          color: Colors.black38,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: _imageBytes != null ? Colors.purpleAccent : Colors.white24,
            width: 2,
          ),
        ),
        child: _imageBytes == null
            ? Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: const [
                  Icon(Icons.add_photo_alternate_outlined,
                      size: 48, color: Colors.white38),
                  SizedBox(height: 8),
                  Text("Tap to select image",
                      style: TextStyle(color: Colors.white38)),
                ],
              )
            : ClipRRect(
                borderRadius: BorderRadius.circular(18),
                child: Image.memory(_imageBytes!, fit: BoxFit.contain),
              ),
      ),
    );
  }

  // ─── BUTTONS ───────────────────────────────
  Widget _buildButtons() {
    return Row(
      children: [
        Expanded(
            child: _actionBtn("Gallery", Icons.image_outlined,
                () => pickImage(ImageSource.gallery))),
        const SizedBox(width: 10),
        Expanded(
            child: _actionBtn("Camera", Icons.camera_alt_outlined,
                () => pickImage(ImageSource.camera))),
        if (_imageBytes != null) ...[
          const SizedBox(width: 10),
          _iconBtn(Icons.refresh, runOCR, tooltip: "Re-run OCR"),
        ],
      ],
    );
  }

  Widget _actionBtn(String label, IconData icon, VoidCallback onTap) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          gradient: const LinearGradient(
            colors: [Color(0xFF6C35DE), Color(0xFF2979FF)],
          ),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 20, color: Colors.white),
            const SizedBox(width: 6),
            Text(label,
                style: const TextStyle(
                    color: Colors.white, fontWeight: FontWeight.w600)),
          ],
        ),
      ),
    );
  }

  Widget _iconBtn(IconData icon, VoidCallback onTap, {String? tooltip}) {
    return Tooltip(
      message: tooltip ?? "",
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Colors.white12,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Icon(icon, color: Colors.white70),
        ),
      ),
    );
  }

  // ─── LANGUAGE PICKER ───────────────────────
  Widget _buildLanguagePicker() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
      decoration: BoxDecoration(
        color: Colors.white10,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Colors.white12),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<String>(
          value: lang,
          isExpanded: true,
          dropdownColor: const Color(0xFF1A1A2E),
          icon: const Icon(Icons.arrow_drop_down, color: Colors.white54),
          items: langs.entries
              .map((e) => DropdownMenuItem(
                    value: e.value,
                    child: Text("🌐  Translate to ${e.key}"),
                  ))
              .toList(),
          onChanged: (v) {
            if (v == null) return;
            setState(() => lang = v);
            if (_imageBytes != null) runOCR();
          },
        ),
      ),
    );
  }

  // ─── STATUS AREA ───────────────────────────
  Widget _buildStatusArea() {
    if (_state == AppState.idle || _state == AppState.done) {
      return const SizedBox.shrink();
    }

    if (_state == AppState.error) {
      return Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.red.withOpacity(0.15),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: Colors.redAccent),
        ),
        child: Row(
          children: [
            const Icon(Icons.error_outline, color: Colors.redAccent),
            const SizedBox(width: 10),
            Expanded(
              child: Text(_errorMsg,
                  style: const TextStyle(color: Colors.redAccent)),
            ),
            TextButton(
              onPressed: runOCR,
              child: const Text("Retry"),
            ),
          ],
        ),
      );
    }

    // wakingServer or processing
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white10,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          const SizedBox(
            width: 20,
            height: 20,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Text(_statusMsg,
                style: const TextStyle(color: Colors.white70)),
          ),
        ],
      ),
    );
  }

  // ─── RESULT CARD ───────────────────────────
  Widget _buildResultCard(String title, String text, Color color,
      {bool showTTS = false}) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.black38,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withOpacity(0.6)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(title,
                  style: TextStyle(
                      color: color, fontWeight: FontWeight.w600, fontSize: 13)),
              const Spacer(),
              IconButton(
                icon: const Icon(Icons.copy, size: 18),
                color: Colors.white54,
                tooltip: "Copy",
                onPressed: () => _copyText(text),
                constraints: const BoxConstraints(),
                padding: const EdgeInsets.all(4),
              ),
              if (showTTS) ...[
                const SizedBox(width: 8),
                IconButton(
                  icon: const Icon(Icons.volume_up, size: 18),
                  color: Colors.white54,
                  tooltip: "Read aloud",
                  onPressed: () => playTTS(text),
                  constraints: const BoxConstraints(),
                  padding: const EdgeInsets.all(4),
                ),
              ],
            ],
          ),
          const SizedBox(height: 8),
          SelectableText(
            text,
            style: const TextStyle(
                color: Colors.white, fontSize: 15, height: 1.5),
          ),
        ],
      ),
    );
  }

  // ─── HISTORY SHEET ─────────────────────────
  Widget _historySheet() {
    return Column(
      children: [
        const Padding(
          padding: EdgeInsets.all(16),
          child: Text("History",
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
        ),
        Expanded(
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: _history.length,
            separatorBuilder: (_, __) => const Divider(color: Colors.white12),
            itemBuilder: (_, i) {
              final h = _history[i];
              return ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(h["ocr"] ?? "",
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white70)),
                subtitle: Text(h["translated"] ?? "",
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.greenAccent)),
                trailing: Text(h["lang"] ?? "",
                    style: const TextStyle(color: Colors.white38)),
                onTap: () {
                  Navigator.pop(context);
                  setState(() {
                    _ocr = h["ocr"] ?? "";
                    _translated = h["translated"] ?? "";
                    _state = AppState.done;
                  });
                },
              );
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: TextButton.icon(
            onPressed: () {
              setState(() => _history.clear());
              Navigator.pop(context);
            },
            icon: const Icon(Icons.delete_outline, color: Colors.redAccent),
            label: const Text("Clear History",
                style: TextStyle(color: Colors.redAccent)),
          ),
        ),
      ],
    );
  }
}