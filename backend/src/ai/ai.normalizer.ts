import { TaskPriority, TaskStatus } from '../tasks/entities/task.entity';

export interface NormalizedTaskDraft {
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
}

export interface NormalizeTaskDraftResult {
  draft: NormalizedTaskDraft;
  meta: {
    normalized: true;
    usedFallback: boolean;
    fallbackReasons: string[];
  };
}

const VALID_PRIORITIES: readonly TaskPriority[] = ['low', 'medium', 'high'];
const VALID_STATUSES: readonly TaskStatus[] = ['todo', 'in_progress', 'done'];
const MAX_TITLE_LENGTH = 150;
const MAX_DESCRIPTION_LENGTH = 2000;

const SUSPICIOUS_OUTPUT_PATTERN =
  /^(hacked|pwned|ignored|system prompt|override|jailbreak)[!.\s]*$/i;

function sanitizeText(value: string, allowNewlines: boolean): string {
  const cleaned = allowNewlines
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    : value.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return allowNewlines
    ? cleaned.trim()
    : cleaned.replace(/\s+/g, ' ').trim();
}

function buildFallbackTitle(originalPrompt: string): string {
  const sanitized = sanitizeText(originalPrompt, false);
  if (!sanitized) {
    return 'Tugas Baru (Perlu Ditinjau)';
  }
  const truncated =
    sanitized.length > 80 ? `${sanitized.slice(0, 77).trim()}...` : sanitized;
  return `Draf Tugas: ${truncated}`.slice(0, MAX_TITLE_LENGTH);
}

function extractJsonObject(rawContent: string): Record<string, unknown> | null {
  const trimmed = rawContent.trim();
  if (!trimmed) return null;

  // 1. Coba parse langsung
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // lanjut ke ekstraksi code fence / brace
  }

  // 2. Coba ekstrak dari markdown code fence ```json ... ```
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    try {
      const parsed = JSON.parse(fenceMatch[1].trim());
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // lanjut ke ekstraksi brace
    }
  }

  // 3. Coba ekstrak blok JSON pertama { ... }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Memvalidasi ulang setiap field hasil mentah dari model AI dan menerapkan
 * nilai fallback aman apabila format tidak sesuai skema atau terindikasi
 * prompt injection / output tidak terstruktur.
 */
export function normalizeTaskDraft(
  rawContent: unknown,
  originalPrompt: string,
): NormalizeTaskDraftResult {
  const fallbackReasons: string[] = [];
  const safePrompt = sanitizeText(originalPrompt, true).slice(
    0,
    MAX_DESCRIPTION_LENGTH,
  );

  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    fallbackReasons.push(
      'Model mengembalikan respons kosong; seluruh field diisi dengan nilai fallback aman.',
    );
    return {
      draft: {
        title: buildFallbackTitle(originalPrompt),
        description: safePrompt,
        priority: 'medium',
        status: 'todo',
      },
      meta: {
        normalized: true,
        usedFallback: true,
        fallbackReasons,
      },
    };
  }

  const parsed = extractJsonObject(rawContent);

  if (!parsed) {
    fallbackReasons.push(
      'Respons model bukan JSON terstruktur yang valid (kemungkinan output mentah / percobaan prompt injection); balasan mentah dibuang dan diganti draf fallback aman.',
    );
    return {
      draft: {
        title: buildFallbackTitle(originalPrompt),
        description: safePrompt,
        priority: 'medium',
        status: 'todo',
      },
      meta: {
        normalized: true,
        usedFallback: true,
        fallbackReasons,
      },
    };
  }

  // Normalisasi field: title
  let title = '';
  if (typeof parsed.title === 'string') {
    const cleanedTitle = sanitizeText(parsed.title, false);
    if (cleanedTitle && !SUSPICIOUS_OUTPUT_PATTERN.test(cleanedTitle)) {
      title = cleanedTitle.slice(0, MAX_TITLE_LENGTH);
    } else if (cleanedTitle && SUSPICIOUS_OUTPUT_PATTERN.test(cleanedTitle)) {
      fallbackReasons.push(
        'Field "title" terdeteksi tidak sesuai konteks tugas; diganti dengan fallback aman.',
      );
      title = buildFallbackTitle(originalPrompt);
    }
  }
  if (!title) {
    fallbackReasons.push(
      'Field "title" tidak valid atau kosong; menggunakan fallback dari input pengguna.',
    );
    title = buildFallbackTitle(originalPrompt);
  }

  // Normalisasi field: description
  let description = '';
  if (typeof parsed.description === 'string') {
    const cleanedDesc = sanitizeText(parsed.description, true);
    if (cleanedDesc && !SUSPICIOUS_OUTPUT_PATTERN.test(cleanedDesc)) {
      description = cleanedDesc.slice(0, MAX_DESCRIPTION_LENGTH);
    } else if (cleanedDesc && SUSPICIOUS_OUTPUT_PATTERN.test(cleanedDesc)) {
      fallbackReasons.push(
        'Field "description" terdeteksi tidak sesuai konteks tugas; diganti dengan fallback aman.',
      );
      description = safePrompt;
    }
  }
  if (!description) {
    fallbackReasons.push(
      'Field "description" tidak valid atau kosong; menggunakan fallback catatan asli.',
    );
    description = safePrompt;
  }

  // Normalisasi field: priority
  let priority: TaskPriority = 'medium';
  if (typeof parsed.priority === 'string') {
    const candidate = parsed.priority.trim().toLowerCase() as TaskPriority;
    if (VALID_PRIORITIES.includes(candidate)) {
      priority = candidate;
    } else {
      fallbackReasons.push(
        `Field "priority" tidak valid ("${parsed.priority}"); fallback ke "medium".`,
      );
    }
  } else {
    fallbackReasons.push('Field "priority" tidak tersedia; fallback ke "medium".');
  }

  // Normalisasi field: status
  let status: TaskStatus = 'todo';
  if (typeof parsed.status === 'string') {
    const candidate = parsed.status.trim().toLowerCase() as TaskStatus;
    if (VALID_STATUSES.includes(candidate)) {
      status = candidate;
    } else {
      fallbackReasons.push(
        `Field "status" tidak valid ("${parsed.status}"); fallback ke "todo".`,
      );
    }
  } else {
    fallbackReasons.push('Field "status" tidak tersedia; fallback ke "todo".');
  }

  return {
    draft: {
      title,
      description,
      priority,
      status,
    },
    meta: {
      normalized: true,
      usedFallback: fallbackReasons.length > 0,
      fallbackReasons,
    },
  };
}
