export class AiUsageDto {
  imports: number;
  maxImports: number;
  neurons: number;
  maxNeurons: number;
}

export class AiUsageResponseDto {
  usage: AiUsageDto | null;
}
