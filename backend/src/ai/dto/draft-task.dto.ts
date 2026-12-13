import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class DraftTaskDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Teks catatan tugas harus berupa string' })
  @IsNotEmpty({ message: 'Teks catatan tugas tidak boleh kosong' })
  @MinLength(5, {
    message: 'Teks catatan tugas minimal 5 karakter agar AI dapat memahami konteks',
  })
  @MaxLength(1000, {
    message: 'Teks catatan tugas maksimal 1000 karakter',
  })
  prompt: string;
}
