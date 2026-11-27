# HTTP API contract

This is the backend-only REST API for RE-DEFINE. All routes are mounted under `/api/v1`. The frontend is a separate repository and consumes this API over HTTP.

The list below was generated from the controllers and DTOs in `src/**` and checked against the contract/e2e suites in `test/contract/*` and `test/*.e2e-spec.ts`.

## 1. Transport and global behavior

| Concern | Behavior |
|---|---|
| Body parser | JSON, 100 KB limit (`413` above the limit) |
| Security headers | Helmet; image responses also send `X-Content-Type-Options: nosniff` |
| Validation | Global `ValidationPipe` with `whitelist`, `forbidNonWhitelisted`, `transform`, `stopAtFirstError: false` |
| Success envelope | `{ "success": true, "data": ..., "meta": ... }`; `meta` is present only for paginated results |
| Raw responses | Program image endpoints use `@SkipEnvelope()` and return image bytes directly |
| Error envelope | `{ "success": false, "statusCode": N, "error": "...", "message": "...", "details"?: [...], "path": "...", "timestamp": "..." }` |
| Pagination query | `page` (default `1`), `limit` (default `10`, max `50`), `search`, `order` (`asc`/`desc`), `sortBy`, `from`, `to` where supported |
| Pagination meta | `{ "page": number, "limit": number, "total": number, "totalPages": number }` |
| Invalid numeric ID | `400` with `details: [{ "field": "id", "messages": ["id must be a positive integer"] }]` |
| Validation failure | `422` with `message: "Validation failed"` and `details: [{ field, messages: string[] }]` |
| DB mapping | `P2002` → `409`, `P2025` → `404`, `P2003` → `409`, `P2023` → `400` |

Named throttlers:

| Name | Limit |
|---|---|
| `default` | 100 requests / 15 minutes (applies to every route) |
| `form` | 5 requests / 1 hour (public forms) |
| `login` | 5 requests / 15 minutes (login endpoints) |
| `admin` | 120 requests / 1 minute (admin and institute authenticated areas) |
| `upload` | 20 requests / 1 hour (image uploads) |

`429` uses the standard error envelope.

## 2. Envelopes and pagination

Successful JSON response:

```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "limit": 10, "total": 0, "totalPages": 0 }
}
```

`meta` is omitted when the endpoint does not paginate.

Error response:

```json
{
  "success": false,
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "message": "Validation failed",
  "details": [{ "field": "email", "messages": ["email must be an email"] }],
  "path": "/api/v1/contact-messages",
  "timestamp": "2026-11-27T12:00:00.000Z"
}
```

`details` is omitted when empty. Stack traces and database driver text are never serialized.

## 3. Authentication, cookies, CORS and Origin guard

### Cookies

| Cookie | Issued by | Attributes |
|---|---|---|
| `rd_admin_token` | admin login and admin password change | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=8h`, `Secure` when `COOKIE_SECURE=true` |
| `rd_institute_token` | institute login and institute password change | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=8h`, `Secure` when `COOKIE_SECURE=true` |

Logout clears the cookie with an expired `Expires` value. Tokens are never returned in JSON bodies. The admin cookie name can be changed with `COOKIE_NAME`; the default is `rd_admin_token`.

### Authentication rules

- Admin routes use `JwtAuthGuard`; the admin must be active and `tokenVersion` must match the token.
- Institute routes use `InstituteJwtAuthGuard`; the application must be approved, active and `tokenVersion` must match.
- An institute with `mustChangePassword=true` may call only `/institute/auth/me`, `/institute/auth/logout` and `/institute/auth/change-password`.
- Wrong-role cookies receive `401`, not `403`.

### CORS and Origin guard

- CORS allows only exact origins listed in `FRONTEND_ORIGINS` and enables credentials.
- `OriginGuard` applies to `POST`, `PATCH`, `PUT` and `DELETE` under `/api/v1/auth`, `/api/v1/admin` and `/api/v1/institute`. A missing `Origin` header is allowed; a non-allow-listed `Origin` returns `403` with `message: "Origin not allowed"`.
- Public form submissions are outside those prefixes, so they are governed by CORS and throttling but not by `OriginGuard`.

## 4. Endpoint catalog

Throttle column shows named limits **in addition** to `default`. Every protected route also follows the authentication rules above.

### 4.1 Health and authentication

| Method / path | Auth / throttle | Request body | Success | Main errors |
|---|---|---|---|---|
| `GET /health` | public / default | — | `200` `{status:'ok',database:'up'}` inside success envelope | `503` `Database unavailable` |
| `POST /auth/login` | public / login | `email`, `password` | `200` `{admin:{id,name,email}}`; sets admin cookie | `401` invalid credentials or locked; `422`; `429` |
| `POST /auth/logout` | public / default | — | `200` `{loggedOut:true}`; clears admin cookie | none; succeeds without a cookie |
| `GET /auth/me` | admin / default | — | `200` `{admin:{id,name,email,lastLoginAt}}` | `401` |
| `POST /auth/change-password` | admin / admin | `currentPassword`, `newPassword` | `200` `{changed:true}`; rotates admin cookie and revokes old token | `400` wrong current or same password; `422` weak password; `401` |
| `POST /institute/auth/login` | public / login | `email`, `password` | `200` `{institute:{id,companyName,email,status,mustChangePassword}}`; sets institute cookie | `401` invalid/locked; `403` pending/rejected/suspended; `422` |
| `POST /institute/auth/logout` | institute / default | — | `200` `{loggedOut:true}`; clears institute cookie | `401` |
| `GET /institute/auth/me` | institute / default | — | `200` institute profile (same fields as login) | `401`; allowed while password change is required |
| `POST /institute/auth/change-password` | institute / default | `currentPassword`, `newPassword` (8–128) | `200` `{changed:true}`; rotates cookie and revokes old token | `400` wrong current or same password; `422`; `401` |

### 4.2 Admin dashboard

| Method / path | Auth / throttle | Request | Success | Errors |
|---|---|---|---|---|
| `GET /admin/dashboard/stats` | admin / admin | — | `200` with count groups `trainerApplications`, `instituteApplications`, `contactMessages`, `programs` and `recent` (up to 5 per group) | `401` |

### 4.3 Public programs

| Method / path | Auth / throttle | Query / params | Success | Errors |
|---|---|---|---|---|
| `GET /programs` | public / default | optional `category`, `location` (slugs), `search` (≤100); unknown keys rejected | `200` success-wrapped list of the 15 public program fields; `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` | none for unknown filters |
| `GET /programs/filter-options` | public / default | — | `200` `{categories:[{id,name,slug}],locations:[{id,name,slug}]}` with the same cache header | — |
| `GET /programs/:slug/image` | public / default | `slug` | `200` raw WebP bytes, no envelope; `ETag`, `Cache-Control: public, max-age=31536000, immutable` | `404` `Program not found` |
| `GET /programs/:slug` | public / default | `slug` | `200` success with `id,slug,title,category,description,shortDescription,startDate,startTime,location,totalSeats,totalDays,price,currency,source,imageUrl` | `404` `Program not found` |

### 4.4 Institute programs

All routes require the institute cookie and the `admin` throttle; image upload also uses `upload`.

| Method / path | Request | Success | Main errors |
|---|---|---|---|
| `POST /institute/programs` | `title`, `categoryId`, `description`, `startDate`, `startTime`, `locationId`, `totalSeats`, `totalDays`, `price`; server-owned fields rejected | `201` program detail with `source:'institute'`, `status:'pending'`, `isPublished:false`, `currency:'PKR'` | `401`, `422` |
| `GET /institute/programs` | pagination + optional `status` | `200` paginated detail list + `meta` | `401`, `422` |
| `GET /institute/programs/:id` | numeric id | `200` full detail | `400`, `404` for missing or foreign program, `401` |
| `GET /institute/programs/:id/image` | numeric id | `200` raw bytes, private `no-store` headers | `400`, `404`, `401` |
| `PUT /institute/programs/:id/image` | multipart `image`, max 5 MB | `200` detail with versioned `imageUrl`; approved/rejected programs reset to pending | `400` missing file, `413` oversized, `404`, `401` |
| `DELETE /institute/programs/:id/image` | numeric id | `200` detail with `imageUrl:null`; idempotent when absent | `400`, `404`, `401` |
| `PATCH /institute/programs/:id` | any create content field, at least one | `200` detail; edits reset approval/publication | `400`, `404`, `422`, `401` |
| `DELETE /institute/programs/:id` | numeric id | `200` `{id,deleted:true}` | `409` for approved programs, `400`, `404`, `401` |
| `GET /institute/program-options` | — | `200` `{categories:[{id,name}],locations:[{id,name}]}` | `401` |

### 4.5 Admin programs

All routes require the admin cookie and the `admin` throttle; image upload also uses `upload`.

| Method / path | Request | Success | Main errors |
|---|---|---|---|
| `GET /admin/programs` | `page,limit,search,order,sortBy,status,source,institute,category,location` | `200` paginated admin detail list + `meta` | `401`, `422` |
| `GET /admin/programs/:id` | numeric id | `200` admin detail | `400`, `404`, `401` |
| `GET /admin/programs/:id/image` | numeric id | `200` raw bytes, private `no-store` headers | `400`, `404`, `401` |
| `POST /admin/programs` | institute content fields plus optional `isPublished`; server-owned fields rejected | `201` detail with `source:'admin'`, `status:'approved'`, `currency:'PKR'` | `401`, `422` |
| `PUT /admin/programs/:id/image` | multipart `image`, max 5 MB | `200` detail with versioned `imageUrl`; status unchanged | `400`, `413`, `404`, `401` |
| `DELETE /admin/programs/:id/image` | numeric id | `200` detail with `imageUrl:null`; idempotent | `400`, `404`, `401` |
| `PATCH /admin/programs/:id/review` | `status` (`approved`/`rejected`), optional `reviewNote`, `isPublished` | `200` detail with `reviewedAt`/`reviewedBy` | `400`, `404`, `422`, `401` |
| `PATCH /admin/programs/:id/publish` | `isPublished` | `200` detail | `409` unless approved, `400`, `404`, `422`, `401` |
| `PATCH /admin/programs/:id` | any content field, at least one | `200` detail; status/publication/ownership unchanged | `400`, `404`, `422`, `401` |
| `DELETE /admin/programs/:id` | numeric id | `200` `{id,deleted:true}` | `400`, `404`, `401` |

### 4.6 Admin categories and locations

All eight routes require the admin cookie and the `admin` throttle. Item shape is `{id,name,slug,programCount,createdAt,updatedAt}`.

| Method / path | Request | Success | Main errors |
|---|---|---|---|
| `GET /admin/categories` | — | `200` success list sorted by name | `401` |
| `POST /admin/categories` | `{name}` (2–150 after normalization) | `201` item | `401`, `409` duplicate, `422` |
| `PATCH /admin/categories/:id` | `{name}` | `200` item | `400`, `404`, `409` duplicate/in-use, `422`, `401` |
| `DELETE /admin/categories/:id` | numeric id | `200` `{id,deleted:true}` | `400`, `404`, `409` in-use, `401` |
| `GET /admin/locations` | — | `200` success list sorted by name | `401` |
| `POST /admin/locations` | `{name}` | `201` item | `401`, `409`, `422` |
| `PATCH /admin/locations/:id` | `{name}` | `200` item | `400`, `404`, `409`, `422`, `401` |
| `DELETE /admin/locations/:id` | numeric id | `200` `{id,deleted:true}` | `400`, `404`, `409` in-use, `401` |

### 4.7 Contact messages

| Method / path | Auth / throttle | Request | Success | Main errors |
|---|---|---|---|---|
| `POST /contact-messages` | public / form | `name`, `email`, optional `phone`, `subject`, `message`, `consentAccepted:true`, optional honeypot `website` | `201` `{id,message}`; honeypot returns `id:null` | `422`; `413` |
| `GET /admin/contact-messages` | admin / admin | pagination, optional `status`, `search`, `from`, `to` | `200` paginated list + `meta` | `401`, `422` |
| `GET /admin/contact-messages/:id` | admin / admin | numeric id | `200` detail with audit fields when handled | `400`, `404`, `401` |
| `PATCH /admin/contact-messages/:id` | admin / admin | `{status}` (`new`/`handled`) | `200` detail | `400`, `404`, `422`, `401` |

### 4.8 Institute applications

Admin routes require the admin cookie and the `admin` throttle.

| Method / path | Auth / throttle | Request | Success | Main errors |
|---|---|---|---|---|
| `POST /institute-applications` | public / form | `companyName`, `contactPersonName`, `email`, `phone`, `industry`, `requirements`, optional `message`, `consentAccepted:true`, `password`, optional honeypot; `confirmPassword` is rejected | `201` `{id,message}`; honeypot returns `id:null` | `409` duplicate, `422`, `413` |
| `GET /admin/institute-applications` | admin / admin | pagination, optional `status`, `search`, `from`, `to` | `200` paginated list + `meta` | `401`, `422` |
| `GET /admin/institute-applications/:id` | admin / admin | numeric id | `200` detail with optional audit fields | `400`, `404`, `401` |
| `PATCH /admin/institute-applications/:id` | admin / admin | optional `status`, `adminNotes`, `reviewNote`; at least one | `200` detail; approval stamps `approvedAt` | `400`, `404`, `422`, `401` |
| `PATCH /admin/institute-applications/:id/account` | admin / admin | `{isActive}` | `200` detail; deactivation revokes tokens | `400`, `404`, `422`, `401` |
| `POST /admin/institute-applications/:id/temporary-password` | admin / admin | numeric id | `200` `{temporaryPassword}` with `Cache-Control: no-store`; plaintext shown once | `400`, `404`, `401` |

`POST /business-applications` is not registered as a controller and returns `404`.

### 4.9 Trainer applications

| Method / path | Auth / throttle | Request | Success | Main errors |
|---|---|---|---|---|
| `POST /trainer-applications` | public / form | `registrationType` (default `individual`); shared `email`, `phone`, `city`, `introduction`, `consentAccepted`, optional honeypot. Individual adds `fullName`, `expertise`, `yearsOfExperience`, `keySkills`. Institute adds `organizationName`, optional `industryFocus`, `organizationSize`, `registrationNumber`, `password`. | `201` `{id,message}`; honeypot returns `id:null` | `409` duplicate email, `422`, `413` |
| `GET /admin/trainer-applications` | admin / admin | pagination, optional `status`, `registrationType`, `search`, `from`, `to` | `200` paginated list + `meta`; keys vary by registration type | `401`, `422` |
| `GET /admin/trainer-applications/:id` | admin / admin | numeric id | `200` detail with type-specific keys | `400`, `404`, `401` |
| `PATCH /admin/trainer-applications/:id` | admin / admin | optional `status`, `adminNotes`; at least one | `200` detail with audit fields | `400`, `404`, `422`, `401` |

## 5. Running behind a frontend proxy

The separate frontend reaches this API through a Next.js rewrite from `/api/v1/*` to the backend. Browsers therefore see one origin, which is what the `HttpOnly`, `SameSite=Lax` login cookies rely on.

- Add every browser-visible frontend origin to `FRONTEND_ORIGINS` exactly, including scheme and port. CORS and `OriginGuard` use this allow-list.
- Set `TRUST_PROXY_HOPS` to the number of trusted proxies between the browser and the backend so client IP-based throttling sees the real client address.
- Use `COOKIE_SECURE=true` when the public origin is HTTPS.
- Do not expose the backend on a different browser-visible host unless `FRONTEND_ORIGINS` and cookie settings are updated accordingly.

For a separately hosted frontend and backend without a rewrite, the same cookie and origin settings still apply, but browsers will see two origins and `SameSite=Lax` behavior must be verified for the intended flows.
