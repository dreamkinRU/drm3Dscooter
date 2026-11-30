/**
 * Контракт AI-провайдера (фаза 2): генерация 3D-модели из фотографий.
 *
 * Вьюер ничего не знает о реализации. Сейчас включена заглушка
 * «AI недоступен»; когда плагин drmAIcu будет готов, достаточно
 * подменить aiProvider на реальную реализацию с тем же интерфейсом.
 */

export type GenerateJobStatus = 'queued' | 'running' | 'done' | 'error';

export interface GenerateJob {
  id: string;
  status: GenerateJobStatus;
  /** URL готового GLB, когда status === 'done' */
  resultUrl?: string;
  /** Человекочитаемая причина, когда status === 'error' */
  error?: string;
}

export interface GenerateModelInput {
  /** Входные фотографии объекта */
  images: Blob[];
  /** Подсказка: что именно на фото */
  hint?: string;
}

export interface AIProvider {
  readonly name: string;
  /** Ставит задачу в очередь и возвращает её идентификатор. */
  generateModel(input: GenerateModelInput): Promise<GenerateJob>;
  /** Опрашивает статус задачи. */
  getJob(id: string): Promise<GenerateJob>;
}

export class AIUnavailableError extends Error {
  constructor(message = 'AI-генерация пока не подключена') {
    super(message);
    this.name = 'AIUnavailableError';
  }
}

/** Заглушка до интеграции с drmAIcu. */
class UnavailableAIProvider implements AIProvider {
  readonly name = 'unavailable';

  async generateModel(): Promise<GenerateJob> {
    throw new AIUnavailableError(
      'AI-генерация будет подключена через drmAIcu (фаза 2 проекта)',
    );
  }

  async getJob(): Promise<GenerateJob> {
    throw new AIUnavailableError('AI-генерация будет подключена через drmAIcu (фаза 2)');
  }
}

export const aiProvider: AIProvider = new UnavailableAIProvider();
