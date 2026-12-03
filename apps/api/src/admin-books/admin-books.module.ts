import { Module } from '@nestjs/common';

import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { GoogleBooksModule } from '../integrations/google-books/google-books.module';
import { BookCoversModule } from '../book-covers/book-covers.module';

import { AdminBooksController } from './admin-books.controller';
import { AdminBooksService } from './admin-books.service';

@Module({
  imports: [AdminAuthModule, GoogleBooksModule, BookCoversModule],
  controllers: [AdminBooksController],
  providers: [AdminBooksService],
})
export class AdminBooksModule {}
