import {
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { RouterLink } from '@angular/router';
import { trimmedRequiredValidator } from '../../../../shared/validators/trimmed-required.validator';
import { Genre } from '../../../catalog/models/catalog.models';
import {
  AdminBook,
  AdminBookSubmission,
  AdminBookTranslation,
  ExternalBookSearchResult,
} from '../../models/admin-book.models';

const optionalTranslationValidator: ValidatorFn = (
  translationGroup: AbstractControl,
): ValidationErrors | null => {
  const title = String(translationGroup.get('title')?.value ?? '').trim();
  const author = String(translationGroup.get('author')?.value ?? '').trim();
  const description = String(
    translationGroup.get('description')?.value ?? '',
  ).trim();
  const hasAnyContent = Boolean(title || author || description);
  return hasAnyContent && (!title || !author)
    ? { incompleteTranslation: true }
    : null;
};

@Component({
  selector: 'app-admin-book-form',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-book-form.html',
  styleUrl: './admin-book-form.scss',
})
export class AdminBookForm {
  private readonly titleInput =
    viewChild.required<ElementRef<HTMLInputElement>>('titleInput');

  private readonly formBuilder = inject(FormBuilder);

  readonly book = input<AdminBook | null>(null);
  readonly genres = input.required<Genre[]>();
  readonly isSaving = input(false);
  readonly externalBookPrefill = input<ExternalBookSearchResult | null>(null);
  readonly saveError = input<string | null>(null);
  readonly saveBook = output<AdminBookSubmission>();

  protected readonly coverFile = signal<File | null>(null);
  protected readonly coverError = signal<string | null>(null);
  private readonly filePreview = signal<string | null>(null);
  private readonly isStoredCoverRemoved = signal(false);

  protected readonly hasAttemptedSubmission = signal(false);
  protected readonly bookForm = this.formBuilder.nonNullable.group({
    translations: this.formBuilder.nonNullable.group({
      uk: this.createRequiredTranslationGroup(),
      en: this.formBuilder.nonNullable.group(
        {
          title: ['', Validators.maxLength(255)],
          author: ['', Validators.maxLength(255)],
          description: [''],
        },
        { validators: optionalTranslationValidator },
      ),
    }),
    coverUrl: [
      '',
      [Validators.pattern(/^https?:\/\/\S+$/), Validators.maxLength(2048)],
    ],
    genreId: ['', Validators.required],
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearFile());
    effect(() => {
      const existingBook = this.book();
      if (existingBook) {
        this.patchExistingBook(existingBook);
        return;
      }
      const externalBookPrefill = this.externalBookPrefill();
      if (externalBookPrefill) {
        this.populateFormFromExternalBook(externalBookPrefill);
      }
    });
  }

  focusTitle(): void {
    this.titleInput().nativeElement.focus();
  }

  protected get coverPreview(): string | null {
    const coverUrl = this.bookForm.controls.coverUrl;
    if (coverUrl.value) {
      return coverUrl.valid ? coverUrl.value : null;
    }
    const book = this.book();
    return (
      this.filePreview() ??
      (this.hasStoredCover(book) && !this.isStoredCoverRemoved()
        ? (book?.coverUrl ?? null)
        : null)
    );
  }

  protected chooseCover(fileInput: HTMLInputElement): void {
    this.selectCover(fileInput.files);
    fileInput.value = '';
  }

  protected dropCover(event: DragEvent): void {
    event.preventDefault();
    this.selectCover(event.dataTransfer?.files);
  }

  private selectCover(files?: FileList | null): void {
    const file = files?.[0];
    if (!file || this.isSaving()) {
      return;
    }
    if (
      files.length !== 1 ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      !file.size ||
      file.size >= 5 * 1024 * 1024
    ) {
      this.coverError.set('admin.books.form.invalidFile');
      return;
    }
    this.clearFile();
    this.bookForm.controls.coverUrl.setValue('');
    this.coverFile.set(file);
    this.filePreview.set(URL.createObjectURL(file));
  }

  protected clearFile(): void {
    const preview = this.filePreview();
    if (preview) {
      URL.revokeObjectURL(preview);
    }
    this.filePreview.set(null);
    this.coverFile.set(null);
    this.coverError.set(null);
  }

  protected removeCover(): void {
    this.clearFile();
    this.isStoredCoverRemoved.set(true);
    this.bookForm.controls.coverUrl.setValue('');
  }

  private coverChanges(): Pick<AdminBookSubmission, 'coverFile' | 'coverUrl'> {
    const file = this.coverFile();
    if (file) {
      return { coverFile: file };
    }
    const coverUrl = this.bookForm.controls.coverUrl.value.trim();
    if (
      !coverUrl &&
      this.hasStoredCover(this.book()) &&
      !this.isStoredCoverRemoved()
    ) {
      return {};
    }
    return { coverUrl: coverUrl || null };
  }

  protected submitBook(): void {
    this.hasAttemptedSubmission.set(true);
    if (this.bookForm.invalid || this.isSaving() || this.coverError()) {
      this.bookForm.markAllAsTouched();
      return;
    }
    const formValue = this.bookForm.getRawValue();
    const englishTranslation = this.normalizeTranslation(
      formValue.translations.en,
    );
    this.saveBook.emit({
      translations: {
        uk: this.normalizeTranslation(formValue.translations.uk),
        ...(englishTranslation.title || englishTranslation.author
          ? { en: englishTranslation }
          : {}),
      },
      ...this.coverChanges(),
      genreId: formValue.genreId,
    });
  }

  protected shouldShowError(control: AbstractControl): boolean {
    return (
      control.invalid &&
      (control.dirty || control.touched || this.hasAttemptedSubmission())
    );
  }

  private createRequiredTranslationGroup() {
    return this.formBuilder.nonNullable.group({
      title: ['', [trimmedRequiredValidator, Validators.maxLength(255)]],
      author: ['', [trimmedRequiredValidator, Validators.maxLength(255)]],
      description: [''],
    });
  }

  private patchExistingBook(book: AdminBook): void {
    this.bookForm.setValue({
      translations: {
        uk: {
          title: book.translations.uk?.title ?? '',
          author: book.translations.uk?.author ?? '',
          description: book.translations.uk?.description ?? '',
        },
        en: {
          title: book.translations.en?.title ?? '',
          author: book.translations.en?.author ?? '',
          description: book.translations.en?.description ?? '',
        },
      },
      coverUrl: this.hasStoredCover(book) ? '' : (book.coverUrl ?? ''),
      genreId: book.genreId,
    });
  }

  private hasStoredCover(book: AdminBook | null): boolean {
    return book?.coverUrl?.startsWith('/api/v1/covers/') ?? false;
  }

  private populateFormFromExternalBook(
    externalBook: ExternalBookSearchResult,
  ): void {
    this.clearFile();
    this.bookForm.patchValue({
      translations: {
        uk: {
          title: externalBook.title,
          author: externalBook.authors.join(', '),
          description: externalBook.description ?? '',
        },
      },
      coverUrl: externalBook.coverUrl ?? '',
    });
  }

  private normalizeTranslation(translation: {
    title: string;
    author: string;
    description: string;
  }): AdminBookTranslation {
    return {
      title: translation.title.trim(),
      author: translation.author.trim(),
      description: translation.description.trim() || null,
    };
  }
}
