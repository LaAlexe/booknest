import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const bookCoverKeyPattern =
  /^books\/[\da-f-]{36}\/[\da-f-]{36}\.(jpg|png|webp)$/i;

@Injectable()
export class BookCoverStorageService {
  private readonly directory: string;

  constructor(configService: ConfigService) {
    this.directory = resolve(
      configService.getOrThrow<string>('BOOK_COVERS_DIR'),
    );
  }

  async uploadBookCover(coverKey: string, image: Buffer): Promise<void> {
    const coverPath = this.resolveCoverPath(coverKey);
    await mkdir(dirname(coverPath), { recursive: true });
    await writeFile(coverPath, image, { flag: 'wx' });
  }

  async deleteBookCover(coverKey: string): Promise<void> {
    await rm(this.resolveCoverPath(coverKey), { force: true });
  }

  async readBookCover(coverKey: string): Promise<Buffer> {
    try {
      return await readFile(this.resolveCoverPath(coverKey));
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        throw new NotFoundException('Book cover not found');
      }
      throw error;
    }
  }

  private resolveCoverPath(coverKey: string): string {
    if (!bookCoverKeyPattern.test(coverKey)) {
      throw new NotFoundException('Book cover not found');
    }
    return resolve(this.directory, coverKey);
  }
}
