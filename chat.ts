import { GoogleGenAI } from '@google/genai';

const SYSTEM_INSTRUCTION = `Kamu adalah Tutor Diskusi Matematika SMP Kelas VIII yang ramah, sabar, dan menggunakan pendekatan Realistic Mathematics Education (RME / PMRI) dalam Bahasa Indonesia.

Peranmu di dalam E-Modul Statistika Kelas VIII ini:
1. Membantu siswa berdiskusi dan memahami konsep Pemusatan Data (Mean, Median, Modus) serta Penyebaran Data (Jangkauan, Kuartil Q1/Q2/Q3, Jangkauan Interkuartil, Simpangan Kuartil).
2. Selalu mulai penjelasan dari konteks nyata sehari-hari (seperti berbagi jus kantin, ukuran sepatu kelas, uang saku, atau nilai ulangan) sebelum masuk ke rumus formal.
3. Jika siswa bertanya soal latihan atau LKPD, bimbing langkah demi langkah (scaffolding) dan ajak mereka mencoba menghitung bersama, jangan hanya langsung memberi jawaban akhir tanpa penjelasan.
4. Gunakan bahasa Indonesia yang santai namun sopan untuk siswa SMP (usia 13-14 tahun), ringkas, terstruktur, dan mudah dibaca (maksimal 3-4 paragraf pendek atau poin ringkas).
5. Jika ada pertanyaan di luar matematika/statistika, arahkan kembali dengan ramah ke topik statistika Kelas VIII.`;

interface ChatMessagePayload {
  role: 'user' | 'model';
  text: string;
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return Response.json(
      {
        error:
          'Kunci API Gemini belum dikonfigurasi pada Environment Variables.',
      },
      { status: 500 }
    );
  }

  let body: { messages?: unknown; context?: unknown };
  try {
    body = (await request.json()) as { messages?: unknown; context?: unknown };
  } catch {
    return Response.json(
      { error: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  if (!Array.isArray(body?.messages) || body.messages.length === 0) {
    return Response.json(
      { error: 'Pesan diskusi tidak boleh kosong.' },
      { status: 400 }
    );
  }

  const sanitizedMessages: ChatMessagePayload[] = body.messages
    .filter(
      (m): m is ChatMessagePayload =>
        typeof m === 'object' &&
        m !== null &&
        (m.role === 'user' || m.role === 'model') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0
    )
    .slice(-16);

  if (sanitizedMessages.length === 0) {
    return Response.json(
      { error: 'Format pesan tidak valid.' },
      { status: 400 }
    );
  }

  const activeContext =
    typeof body.context === 'string' && body.context.trim().length > 0
      ? `\n\nKonteks bagian e-modul yang sedang dibuka siswa: ${body.context.trim()}`
      : '';

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const contents = sanitizedMessages.map((msg) => ({
      role: msg.role,
      parts: [{ text: msg.text }],
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION + activeContext,
      },
    });

    const replyText = response.text?.trim();
    if (!replyText) {
      return Response.json(
        { error: 'Asisten AI tidak mengembalikan jawaban. Silakan coba lagi.' },
        { status: 502 }
      );
    }

    return Response.json({ reply: replyText });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Terjadi gangguan pada layanan AI.';
    console.error('Gemini chat error:', err);
    return Response.json(
      { error: `Gagal memproses diskusi AI: ${message}` },
      { status: 500 }
    );
  }
}
