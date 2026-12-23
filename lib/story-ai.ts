import { InputError } from './session';
import { Memory, dateLabel, sortMemories } from './memory-types';
import { Scene } from './movie-types';
import { readImage } from './storage';
export async function createStory(
  memories: Memory[],
  style: string,
  duration: number,
  language: string,
): Promise<{ title: string; scenes: Scene[] }> {
  const useGemini =
    process.env.AI_PROVIDER === 'gemini' ||
    (!process.env.OPENAI_API_KEY && !!process.env.GEMINI_API_KEY);
  const key = useGemini ? process.env.GEMINI_API_KEY : process.env.OPENAI_API_KEY;
  if (!key)
    throw new InputError(
      'Chưa cấu hình OPENAI_API_KEY hoặc GEMINI_API_KEY để tạo kịch bản AI.',
      503,
    );
  const sorted = sortMemories(memories);
  const parts: any[] = [
    {
      type: 'text',
      text:
        'Bạn là biên kịch video kỷ niệm. Viết bằng ' +
        language +
        '. Phong cách ' +
        style +
        '. Tổng thời lượng ' +
        duration +
        ' giây. Chỉ sử dụng sự kiện người dùng cung cấp, không suy đoán danh tính hay tạo sự kiện mới. Trả JSON {title, scenes:[{memoryId,photoId,caption,seconds}]}. Dùng ID có thật, photoId có thể bỏ trống cho cảnh chữ. Mỗi cảnh 2-15 giây, caption ngắn tối đa 130 ký tự. Sắp xếp theo trình tự dữ liệu, không gán ngày cho kỷ niệm chưa rõ năm. Chỉ chọn ảnh phù hợp, tránh trùng ảnh.',
    },
  ];
  let images = 0;
  for (const m of sorted) {
    parts.push({
      type: 'text',
      text: JSON.stringify({
        memoryId: m._id,
        date: dateLabel(m.date),
        content: m.content,
        photoIds: m.photos.map((p) => p.id),
      }),
    });
    for (const p of m.photos.slice(0, 2)) {
      if (images >= 24) break;
      parts.push({ type: 'text', text: 'Ảnh ' + p.id });
      const data = await readImage(p.id, 'thumb');
      parts.push({
        type: 'image_url',
        image_url: { url: 'data:image/webp;base64,' + data.toString('base64'), detail: 'low' },
      });
      images++;
    }
  }
  const response = useGemini
    ? await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(process.env.GEMINI_MODEL || 'gemini-2.5-flash') +
          ':generateContent',
        {
          method: 'POST',
          headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: parts.map((p) =>
                  p.type === 'text'
                    ? { text: p.text }
                    : {
                        inlineData: { mimeType: 'image/webp', data: p.image_url.url.split(',')[1] },
                      },
                ),
              },
            ],
            generationConfig: { responseMimeType: 'application/json' },
          }),
          signal: AbortSignal.timeout(120000),
        },
      )
    : await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          messages: [{ role: 'user', content: parts }],
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(120000),
      });
  if (!response.ok)
    throw new InputError(
      'AI không thể tạo kịch bản. Vui lòng kiểm tra cấu hình hoặc thử lại.',
      502,
    );
  const data = await response.json();
  let story;
  try {
    story = JSON.parse(
      useGemini
        ? data.candidates[0].content.parts
            .filter((p) => !p.thought)
            .map((p) => p.text || '')
            .join('')
        : data.choices[0].message.content,
    );
  } catch {
    throw new InputError('AI trả về kịch bản không hợp lệ.', 502);
  }
  if (!Array.isArray(story.scenes)) throw new InputError('AI trả về kịch bản không hợp lệ.', 502);
  const map = new Map(sorted.map((m) => [String(m._id), m]));
  const scenes = story.scenes.slice(0, 60).flatMap((s) => {
    const m = map.get(String(s.memoryId));
    if (!m) return [];
    const photoId = m.photos.some((p) => p.id === s.photoId) ? s.photoId : undefined;
    return [
      {
        memoryId: String(m._id),
        photoId,
        caption: String(s.caption || '').slice(0, 130),
        seconds: Math.max(2, Math.min(15, Math.round(Number(s.seconds) || 5))),
      },
    ];
  });
  if (!scenes.length) throw new InputError('AI chưa tạo được cảnh phù hợp.', 502);
  return { title: String(story.title || 'Câu chuyện của chúng mình').slice(0, 120), scenes };
}
