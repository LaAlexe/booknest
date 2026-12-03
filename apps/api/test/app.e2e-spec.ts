import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BookStatus, ContentLocale, ReservationStatus } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { BookCoverStorageService } from '../src/book-covers/book-cover-storage.service';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/database/prisma.service';

describe('AppController (e2e)', () => {
  let coverDirectory: string;
  let bookCoverStorage: BookCoverStorageService;
  let apiApplication: INestApplication<App>;
  const findManyBooks = jest.fn();
  const findBook = jest.fn();
  const countBooks = jest.fn();
  const findManyGenres = jest.fn();
  const runTransaction = jest.fn();
  const claimAvailableBook = jest.fn();
  const createReservation = jest.fn();
  type ReservationTransactionOperation = (transactionClient: {
    $queryRaw: typeof claimAvailableBook;
    reservation: { create: typeof createReservation };
  }) => Promise<unknown>;
  const publicBook = {
    id: '6c06bb7b-5294-4a22-b37c-d69214c08062',
    title: 'The Hobbit',
    author: 'J. R. R. Tolkien',
    description: null,
    coverUrl: null,
    status: BookStatus.AVAILABLE,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    genre: {
      id: '87de0284-9b75-4395-9bd8-1217e374ef78',
      name: 'Fantasy',
      slug: 'fantasy',
    },
  };
  const storedPublicBook = {
    id: publicBook.id,
    coverKey: null,
    coverUrl: publicBook.coverUrl,
    status: publicBook.status,
    createdAt: publicBook.createdAt,
    updatedAt: publicBook.updatedAt,
    translations: [
      {
        locale: ContentLocale.en,
        title: publicBook.title,
        author: publicBook.author,
        description: publicBook.description,
      },
    ],
    genre: {
      id: publicBook.genre.id,
      slug: publicBook.genre.slug,
      translations: [{ locale: ContentLocale.en, name: publicBook.genre.name }],
    },
  };
  const publicReservation = {
    id: 'eb3865f0-8ef4-41a4-bc57-7c762806438d',
    bookId: publicBook.id,
    requesterName: 'Svitlana',
    telegramUsername: '@username',
    status: ReservationStatus.RESERVED,
    reservedAt: new Date('2026-08-10T12:00:00.000Z'),
    borrowedAt: null,
    returnedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: new Date('2026-08-10T12:00:00.000Z'),
    updatedAt: new Date('2026-08-10T12:00:00.000Z'),
    book: { status: BookStatus.RESERVED },
  };

  const executeReservationTransaction = (
    transactionOperation: ReservationTransactionOperation,
  ): Promise<unknown> =>
    transactionOperation({
      $queryRaw: claimAvailableBook,
      reservation: { create: createReservation },
    });

  beforeAll(async () => {
    coverDirectory = await mkdtemp(join(tmpdir(), 'booknest-covers-'));
    bookCoverStorage = new BookCoverStorageService(
      new ConfigService({ BOOK_COVERS_DIR: coverDirectory }),
    );
  });

  afterAll(async () => {
    await rm(coverDirectory, { recursive: true, force: true });
  });

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BookCoverStorageService)
      .useValue(bookCoverStorage)
      .overrideProvider(PrismaService)
      .useValue({
        book: {
          findMany: findManyBooks,
          findFirst: findBook,
          count: countBooks,
        },
        genre: { findMany: findManyGenres },
        reservation: { create: createReservation },
        $queryRaw: claimAvailableBook,
        $transaction: runTransaction,
      })
      .compile();

    apiApplication = moduleFixture.createNestApplication();
    apiApplication.setGlobalPrefix('api/v1');
    apiApplication.useGlobalPipes(
      new ValidationPipe({
        forbidNonWhitelisted: true,
        transform: true,
        whitelist: true,
      }),
    );
    await apiApplication.init();

    jest.clearAllMocks();
    findManyBooks.mockResolvedValue([]);
    countBooks.mockResolvedValue(0);
    runTransaction.mockResolvedValue([[], 0]);
    findManyGenres.mockResolvedValue([]);
  });

  it('/api/v1/health (GET)', () => {
    return request(apiApplication.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('serves a stored cover at the URL returned by the public catalog', async () => {
    const coverKey = `books/${publicBook.id}/81bd453e-c5d3-4f66-9c70-847483dce162.png`;
    const image = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0v8AAAAASUVORK5CYII=',
      'base64',
    );
    await bookCoverStorage.uploadBookCover(coverKey, image);
    findBook.mockResolvedValue({ ...storedPublicBook, coverKey });
    const coverUrl = `/api/v1/covers/${coverKey}`;

    await request(apiApplication.getHttpServer())
      .get(`/api/v1/books/${publicBook.id}`)
      .expect(200)
      .expect((catalogResponse) => {
        expect(catalogResponse.body).toMatchObject({ coverUrl });
      });

    await request(apiApplication.getHttpServer())
      .get(coverUrl)
      .expect(200)
      .expect('Content-Type', 'image/png')
      .expect('X-Content-Type-Options', 'nosniff')
      .expect((coverResponse) => {
        expect(coverResponse.body).toEqual(image);
      });

    await bookCoverStorage.deleteBookCover(coverKey);
    await request(apiApplication.getHttpServer()).get(coverUrl).expect(404);
  });

  it('rejects cover requests with path separators in the file name', async () => {
    await request(apiApplication.getHttpServer())
      .get(`/api/v1/covers/books/${publicBook.id}/..%2fconfiguration.png`)
      .expect(404);
  });

  it('/api/v1/books (GET)', () => {
    runTransaction.mockResolvedValue([[storedPublicBook], 1]);

    return request(apiApplication.getHttpServer())
      .get('/api/v1/books?page=1&pageSize=10&genre=fantasy&q=hobbit')
      .expect(200)
      .expect({
        data: [
          {
            ...publicBook,
            createdAt: publicBook.createdAt.toISOString(),
            updatedAt: publicBook.updatedAt.toISOString(),
          },
        ],
        meta: {
          page: 1,
          pageSize: 10,
          total: 1,
          totalPages: 1,
        },
      });
  });

  it('/api/v1/books/:id (GET)', () => {
    findBook.mockResolvedValue(storedPublicBook);

    return request(apiApplication.getHttpServer())
      .get(`/api/v1/books/${publicBook.id}`)
      .expect(200)
      .expect({
        ...publicBook,
        createdAt: publicBook.createdAt.toISOString(),
        updatedAt: publicBook.updatedAt.toISOString(),
      });
  });

  it('/api/v1/genres (GET)', () => {
    findManyGenres.mockResolvedValue([
      {
        id: publicBook.genre.id,
        slug: publicBook.genre.slug,
        translations: [
          { locale: ContentLocale.en, name: publicBook.genre.name },
        ],
      },
    ]);

    return request(apiApplication.getHttpServer())
      .get('/api/v1/genres')
      .expect(200)
      .expect([publicBook.genre]);
  });

  it('/api/v1/books/:bookId/reservations (POST)', () => {
    runTransaction.mockImplementation(executeReservationTransaction);
    claimAvailableBook.mockResolvedValue([{ id: publicBook.id }]);
    createReservation.mockResolvedValue(publicReservation);

    return request(apiApplication.getHttpServer())
      .post(`/api/v1/books/${publicBook.id}/reservations`)
      .send({
        requesterName: ' Svitlana ',
        telegramUsername: 'USERNAME',
      })
      .expect(201)
      .expect({
        ...publicReservation,
        reservedAt: publicReservation.reservedAt.toISOString(),
        createdAt: publicReservation.createdAt.toISOString(),
        updatedAt: publicReservation.updatedAt.toISOString(),
      });
  });

  it('rejects invalid reservation input and book identifiers', async () => {
    await request(apiApplication.getHttpServer())
      .post(`/api/v1/books/${publicBook.id}/reservations`)
      .send({ requesterName: ' ', telegramUsername: '@username' })
      .expect(400);
    await request(apiApplication.getHttpServer())
      .post(`/api/v1/books/${publicBook.id}/reservations`)
      .send({ requesterName: 'Svitlana', telegramUsername: '@bad-name' })
      .expect(400);
    await request(apiApplication.getHttpServer())
      .post('/api/v1/books/not-a-uuid/reservations')
      .send({ requesterName: 'Svitlana', telegramUsername: '@username' })
      .expect(400);
  });

  it('returns BOOK_NOT_AVAILABLE when a book cannot be claimed', () => {
    runTransaction.mockImplementation(executeReservationTransaction);
    claimAvailableBook.mockResolvedValue([]);

    return request(apiApplication.getHttpServer())
      .post(`/api/v1/books/${publicBook.id}/reservations`)
      .send({ requesterName: 'Svitlana', telegramUsername: '@username' })
      .expect(409)
      .expect(/BOOK_NOT_AVAILABLE/);
  });

  it('rejects invalid pagination and route identifiers', async () => {
    await request(apiApplication.getHttpServer())
      .get('/api/v1/books?page=0')
      .expect(400);
    await request(apiApplication.getHttpServer())
      .get('/api/v1/books/not-a-uuid')
      .expect(400);
  });

  afterEach(async () => {
    await apiApplication.close();
  });
});
