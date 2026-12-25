export class ErrorResponseDto {
  error: string;
  field?: string;
  code?: string;
  file?: string;
  missing?: string[];
}
