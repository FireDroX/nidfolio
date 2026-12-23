import type { PathStepKind } from '../entities/path-step.entity.js';
import type { TranslatedTextDto } from './profile-response.dto.js';

export class PathStepResponseDto {
  id: number;
  kind: PathStepKind;
  title: TranslatedTextDto;
  place: string;
  startedOn: string | null;
  endedOn: string | null;
  description: TranslatedTextDto;
  stack: string[];
}
