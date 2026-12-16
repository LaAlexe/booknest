import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideTranslationTesting } from '../../../../shared/testing/translation-testing.providers';
import { AdminBookForm } from './admin-book-form';
import {
  AdminBook,
  ExternalBookSearchResult,
} from '../../models/admin-book.models';

const externalBook: ExternalBookSearchResult = {
  externalId: 'google-book-1',
  title: 'Good Omens',
  authors: ['Terry Pratchett', 'Neil Gaiman'],
  description: 'The apocalypse is coming.',
  coverUrl: 'https://books.google.com/good-omens.jpg',
  isbn: '9780060853983',
  publishedDate: '2006',
  language: 'en',
  categories: ['Fiction'],
};

describe('AdminBookForm', () => {
  let bookFormFixture: ComponentFixture<AdminBookForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminBookForm],
      providers: [provideRouter([]), provideTranslationTesting()],
    }).compileComponents();
    bookFormFixture = TestBed.createComponent(AdminBookForm);
    bookFormFixture.componentRef.setInput('genres', [
      { id: 'genre-1', name: 'Fantasy', slug: 'fantasy' },
    ]);
    bookFormFixture.detectChanges();
  });

  it('renders separate English and Ukrainian metadata sections', () => {
    const bookFormText = getBookFormElement().textContent;

    expect(bookFormText).toContain('English');
    expect(bookFormText).toContain('Enter the title and author in Ukrainian');
    expect(bookFormText).toContain('Українська');
    expect(bookFormText).toContain('Optional English translation');
  });

  it('shows validation errors and does not save an invalid book', () => {
    const saveSpy = vi.fn();
    bookFormFixture.componentInstance.saveBook.subscribe(saveSpy);

    submitForm();
    bookFormFixture.detectChanges();

    expect(getBookFormElement().textContent).toContain('Enter a title');
    expect(getBookFormElement().textContent).toContain('Enter an author');
    expect(getBookFormElement().textContent).toContain('Select a genre');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('emits trimmed catalog fields without a status field', () => {
    const saveSpy = vi.fn();
    bookFormFixture.componentInstance.saveBook.subscribe(saveSpy);
    setInput('#book-title-uk', ' The Hobbit ');
    setInput('#book-author-uk', ' J. R. R. Tolkien ');
    setInput('#book-genre', 'genre-1');

    submitForm();

    expect(saveSpy).toHaveBeenCalledWith({
      translations: {
        uk: {
          title: 'The Hobbit',
          author: 'J. R. R. Tolkien',
          description: null,
        },
      },
      coverUrl: null,
      genreId: 'genre-1',
    });
  });

  it('emits optional English translation fields when supplied', () => {
    const saveSpy = vi.fn();
    bookFormFixture.componentInstance.saveBook.subscribe(saveSpy);
    setInput('#book-title', 'The Hobbit');
    setInput('#book-author', 'J. R. R. Tolkien');
    setInput('#book-title-uk', ' Гобіт ');
    setInput('#book-author-uk', ' Дж. Р. Р. Толкін ');
    setInput('#book-genre', 'genre-1');

    submitForm();

    expect(saveSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        translations: {
          en: {
            title: 'The Hobbit',
            author: 'J. R. R. Tolkien',
            description: null,
          },
          uk: {
            title: 'Гобіт',
            author: 'Дж. Р. Р. Толкін',
            description: null,
          },
        },
      }),
    );
  });

  it('rejects a partial English translation', () => {
    const saveSpy = vi.fn();
    bookFormFixture.componentInstance.saveBook.subscribe(saveSpy);
    setInput('#book-title', 'The Hobbit');
    setInput('#book-author-uk', 'Дж. Р. Р. Толкін');
    setInput('#book-title-uk', 'Гобіт');
    setInput('#book-genre', 'genre-1');

    submitForm();
    bookFormFixture.detectChanges();

    expect(getBookFormElement().textContent).toContain(
      'Enter both English title and author',
    );
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('prefills editable fields without changing genre or submitting', () => {
    const saveSpy = vi.fn();
    bookFormFixture.componentInstance.saveBook.subscribe(saveSpy);
    setInput('#book-genre', 'genre-1');

    bookFormFixture.componentRef.setInput('externalBookPrefill', externalBook);
    bookFormFixture.detectChanges();

    expect(getInputValue('#book-title')).toBe('');
    expect(getInputValue('#book-title-uk')).toBe('Good Omens');
    expect(getInputValue('#book-author-uk')).toBe(
      'Terry Pratchett, Neil Gaiman',
    );
    expect(getInputValue('#book-description-uk')).toBe(
      'The apocalypse is coming.',
    );
    expect(getInputValue('#book-cover')).toBe(
      'https://books.google.com/good-omens.jpg',
    );
    expect(getInputValue('#book-genre')).toBe('genre-1');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'changes a stored cover only on explicit removal (remove: %s)',
    (shouldRemove) => {
      const saveSpy = vi.fn();
      bookFormFixture.componentInstance.saveBook.subscribe(saveSpy);
      const book: AdminBook = {
        id: 'book-1',
        title: 'The Hobbit',
        author: 'J. R. R. Tolkien',
        description: null,
        coverUrl: '/api/v1/covers/books/book-1/cover.png',
        status: 'AVAILABLE',
        genreId: 'genre-1',
        genre: { id: 'genre-1', name: 'Fantasy', slug: 'fantasy' },
        translations: {
          uk: {
            title: 'The Hobbit',
            author: 'J. R. R. Tolkien',
            description: null,
          },
        },
        isArchived: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      bookFormFixture.componentRef.setInput('book', book);
      bookFormFixture.detectChanges();

      expect(
        getBookFormElement().querySelector('img')?.getAttribute('src'),
      ).toBe(book.coverUrl);
      if (shouldRemove) {
        getBookFormElement()
          .querySelector<HTMLButtonElement>('.cover-action')
          ?.click();
      }
      setInput('#book-title-uk', 'The Hobbit, revised');
      submitForm();

      expect(saveSpy).toHaveBeenCalledExactlyOnceWith({
        translations: {
          uk: {
            title: 'The Hobbit, revised',
            author: book.author,
            description: null,
          },
        },
        ...(shouldRemove ? { coverUrl: null } : {}),
        genreId: book.genreId,
      });
    },
  );

  it('previews a dropped cover and switches back to a URL', () => {
    const file = new File(['cover'], 'cover.webp', { type: 'image/webp' });
    setInput('#book-cover', 'https://example.com/old.png');
    dropCover(file);
    expect(getInputValue('#book-cover')).toBe('');
    expect(getBookFormElement().querySelector('img')?.src).toMatch(/^blob:/);
    expect(getBookFormElement().textContent).toContain(file.name);
    setInput('#book-cover', 'https://example.com/new.png');
    bookFormFixture.detectChanges();
    expect(getBookFormElement().querySelector('img')?.src).toBe(
      'https://example.com/new.png',
    );
    expect(getBookFormElement().textContent).not.toContain(file.name);
  });

  it.each([
    new File(['text'], 'cover.txt', { type: 'text/plain' }),
    new File([new Uint8Array(5 * 1024 * 1024)], 'large.jpg', {
      type: 'image/jpeg',
    }),
    new File([], 'empty.png', { type: 'image/png' }),
  ])('rejects invalid cover $name', (file) => {
    dropCover(file);
    expect(
      getBookFormElement().querySelector('[role=alert]')?.textContent,
    ).toContain('Choose one non-empty');
    expect(getBookFormElement().querySelector('img')).toBeNull();
  });

  function dropCover(file: File): void {
    bookFormFixture.debugElement
      .query(By.css('.cover-drop'))
      .triggerEventHandler('drop', {
        preventDefault: vi.fn(),
        dataTransfer: { files: [file] },
      });
    bookFormFixture.detectChanges();
  }

  it('uses empty form values for missing external description and cover', () => {
    bookFormFixture.componentRef.setInput('externalBookPrefill', {
      ...externalBook,
      description: null,
      coverUrl: null,
    });
    bookFormFixture.detectChanges();

    expect(getInputValue('#book-description-uk')).toBe('');
    expect(getInputValue('#book-cover')).toBe('');
  });

  function getBookFormElement(): HTMLElement {
    return bookFormFixture.nativeElement as HTMLElement;
  }

  function setInput(selector: string, inputValue: string): void {
    const formControl = getBookFormElement().querySelector(selector);
    expect(formControl).not.toBeNull();
    if (!(
      formControl instanceof HTMLInputElement ||
      formControl instanceof HTMLSelectElement
    )) {
      return;
    }
    formControl.value = inputValue;
    formControl.dispatchEvent(new Event('input'));
    formControl.dispatchEvent(new Event('change'));
  }

  function getInputValue(selector: string): string {
    const formControl = getBookFormElement().querySelector(selector);
    expect(formControl).not.toBeNull();
    if (
      formControl instanceof HTMLInputElement ||
      formControl instanceof HTMLSelectElement ||
      formControl instanceof HTMLTextAreaElement
    ) {
      return formControl.value;
    }
    return '';
  }

  function submitForm(): void {
    bookFormFixture.debugElement
      .query(By.css('form'))
      .triggerEventHandler('ngSubmit');
  }
});
