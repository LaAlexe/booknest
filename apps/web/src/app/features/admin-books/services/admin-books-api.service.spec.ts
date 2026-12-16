import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminBooksApiService } from './admin-books-api.service';

describe('AdminBooksApiService', () => {
  let adminBooksApiService: AdminBooksApiService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    adminBooksApiService = TestBed.inject(AdminBooksApiService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTestingController.verify());

  it('uploads the cover as an authenticated multipart request', () => {
    const file = new File(['cover'], 'cover.png', { type: 'image/png' });
    adminBooksApiService.uploadCover('book-1', file).subscribe();
    const upload = httpTestingController.expectOne(
      '/api/v1/admin/books/book-1/cover',
    );
    expect(upload.request.method).toBe('POST');
    expect(upload.request.withCredentials).toBe(true);
    const body: unknown = upload.request.body;
    expect(body instanceof FormData && body.get('file')).toBe(file);
    upload.flush({});
  });

  it('uses authenticated admin book endpoints', () => {
    adminBooksApiService.getBooks().subscribe();
    const listRequest = httpTestingController.expectOne(
      '/api/v1/admin/books?locale=en',
    );
    expect(listRequest.request.withCredentials).toBe(true);
    listRequest.flush([]);

    adminBooksApiService.archiveBook('book-1').subscribe();
    const archiveRequest = httpTestingController.expectOne(
      '/api/v1/admin/books/book-1/archive',
    );
    expect(archiveRequest.request.method).toBe('POST');
    expect(archiveRequest.request.withCredentials).toBe(true);
    archiveRequest.flush({});
  });

  it('searches the authenticated external books endpoint with query parameters', () => {
    adminBooksApiService.searchExternalBooks('The Hobbit').subscribe();

    const searchRequest = httpTestingController.expectOne(
      '/api/v1/admin/books/search-external?q=The%20Hobbit',
    );
    expect(searchRequest.request.method).toBe('GET');
    expect(searchRequest.request.withCredentials).toBe(true);
    searchRequest.flush([]);
  });
});
