import { Controller, Get, Header, Param, StreamableFile } from '@nestjs/common';
import { extname } from 'node:path';
import { BookCoverStorageService } from './book-cover-storage.service';

const coverContentTypes: Readonly<Record<string, string>> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

@Controller('covers')
export class BookCoversController {
  constructor(private readonly bookCoverStorage: BookCoverStorageService) {}

  @Get('books/:bookId/:fileName')
  @Header('X-Content-Type-Options', 'nosniff')
  async getCover(
    @Param('bookId') bookId: string,
    @Param('fileName') fileName: string,
  ): Promise<StreamableFile> {
    const image = await this.bookCoverStorage.readBookCover(
      `books/${bookId}/${fileName}`,
    );
    return new StreamableFile(image, {
      type: coverContentTypes[extname(fileName)],
    });
  }
}
