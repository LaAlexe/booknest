import { Module } from '@nestjs/common';
import { BookCoverStorageService } from './book-cover-storage.service';
import { BookCoversController } from './book-covers.controller';

@Module({
  controllers: [BookCoversController],
  providers: [BookCoverStorageService],
  exports: [BookCoverStorageService],
})
export class BookCoversModule {}
