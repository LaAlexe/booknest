import {
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { concatMap, finalize, forkJoin, Observable, of } from 'rxjs';
import { AdminNavigation } from '../../../../shared/components/admin-navigation/admin-navigation';
import { TranslatePipe } from '@ngx-translate/core';
import { Genre } from '../../../catalog/models/catalog.models';
import { CatalogApiService } from '../../../catalog/services/catalog-api.service';
import { LanguageService } from '../../../../shared/services/language.service';
import { AdminBookForm } from '../../components/admin-book-form/admin-book-form';
import {
  AdminBook,
  AdminBookSubmission,
  ExternalBookSearchResult,
} from '../../models/admin-book.models';
import { AdminBooksApiService } from '../../services/admin-books-api.service';

@Component({
  selector: 'app-admin-book-editor-page',
  imports: [
    AdminBookForm,
    AdminNavigation,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  templateUrl: './admin-book-editor-page.html',
  styleUrl: './admin-book-editor-page.scss',
})
export class AdminBookEditorPage implements OnInit {
  private readonly bookForm = viewChild.required(AdminBookForm);

  private readonly adminBooksApiService = inject(AdminBooksApiService);
  private readonly catalogApiService = inject(CatalogApiService);
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly languageService = inject(LanguageService);
  private bookId = this.activatedRoute.snapshot.paramMap.get('bookId');

  protected readonly book = signal<AdminBook | null>(null);
  protected readonly genres = signal<Genre[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly hasLoadError = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly isEditing = this.bookId !== null;
  protected readonly externalSearchControl = new FormControl('', {
    nonNullable: true,
  });
  protected readonly externalSearchResults = signal<ExternalBookSearchResult[]>(
    [],
  );
  protected readonly selectedExternalBook =
    signal<ExternalBookSearchResult | null>(null);
  protected readonly isExternalSearchLoading = signal(false);
  protected readonly externalSearchError = signal<string | null>(null);
  protected readonly hasExternalSearchCompleted = signal(false);

  ngOnInit(): void {
    const bookRequest: Observable<AdminBook | null> = this.bookId
      ? this.adminBooksApiService.getBook(
          this.bookId,
          this.languageService.currentLanguage(),
        )
      : of(null);
    forkJoin({
      book: bookRequest,
      genres: this.catalogApiService.getGenres(
        this.languageService.currentLanguage(),
      ),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: ({ book, genres }) => {
          this.book.set(book);
          this.genres.set(genres);
        },
        error: () => this.hasLoadError.set(true),
      });
  }

  protected saveBook({ coverFile, ...bookInput }: AdminBookSubmission): void {
    if (this.isSaving()) {
      return;
    }
    this.isSaving.set(true);
    this.saveError.set(null);
    let errorMessage = 'admin.books.saveError';
    const saveRequest = this.bookId
      ? this.adminBooksApiService.updateBook(this.bookId, bookInput)
      : this.adminBooksApiService.createBook(bookInput);
    saveRequest
      .pipe(
        concatMap((savedBook) => {
          if (!coverFile) {
            return of(savedBook);
          }
          // A retry after a failed upload must update the already saved book.
          this.bookId = savedBook.id;
          errorMessage = 'admin.books.coverUploadError';
          return this.adminBooksApiService.uploadCover(savedBook.id, coverFile);
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isSaving.set(false)),
      )
      .subscribe({
        next: () => void this.router.navigate(['/admin/books']),
        error: () => this.saveError.set(errorMessage),
      });
  }

  protected searchExternalBooks(): void {
    const trimmedQuery = this.externalSearchControl.value.trim();
    if (!trimmedQuery || this.isExternalSearchLoading()) {
      return;
    }
    this.isExternalSearchLoading.set(true);
    this.externalSearchError.set(null);
    this.hasExternalSearchCompleted.set(false);
    this.adminBooksApiService
      .searchExternalBooks(trimmedQuery)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isExternalSearchLoading.set(false)),
      )
      .subscribe({
        next: (externalBooks) => {
          this.externalSearchResults.set(externalBooks);
          this.hasExternalSearchCompleted.set(true);
        },
        error: () => {
          this.externalSearchResults.set([]);
          this.externalSearchError.set('admin.books.externalSearch.error');
          this.hasExternalSearchCompleted.set(true);
        },
      });
  }

  protected selectExternalBook(externalBook: ExternalBookSearchResult): void {
    this.selectedExternalBook.set(externalBook);
    this.bookForm().focusTitle();
  }
}
