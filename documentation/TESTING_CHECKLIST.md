# BOOKORA Testing Checklist

1. [ ] **Customer Registration**: Register a new customer on `/register`, confirm user saved in `users` table and JWT issued.
2. [ ] **Customer Login & Logout**: Log out and log back in on `/login`.
3. [ ] **Admin Login**: Log in on `/admin/login` using admin credentials from `.env`.
4. [ ] **Book Uploading**: In `/admin` -> Books & Uploads -> Add Book.
5. [ ] **Cover Image Uploading**: Attach a `.png` or `.jpg` cover (verify magic-byte rejection if invalid file uploaded).
6. [ ] **PDF Uploading**: Attach a `.pdf` file (works on both desktop and Android Chrome file picker).
7. [ ] **Book Publishing**: Publish book and verify immediate visibility on storefront.
8. [ ] **Storefront Discovery**: Confirm newly published book appears in Home & Explore.
9. [ ] **Book Searching & Filtering**: Search by title/author and filter by category, price, and sort order on `/explore`.
10. [ ] **Book Details**: Open `/books/:slug`, check pages, price, discount, reviews, and preview first N pages.
11. [ ] **Razorpay Test Payment**: Click Buy Now on a paid book with Razorpay Test Mode credentials configured; complete UPI/Card test flow.
12. [ ] **Payment Verification**: Confirm `/api/payments/verify` marks order `paid`, inserts `payments` & `purchases` rows, and unlocks book.
13. [ ] **Purchase History**: Check `/account` -> Purchases & Payments tab and `/admin` -> Orders tab.
14. [ ] **My Library**: Confirm book appears in `/library` with Continue Reading and Download buttons.
15. [ ] **PDF Reading**: Open `/reader/:id`, navigate pages, zoom in/out, toggle fullscreen.
16. [ ] **PDF Downloading**: Click Download PDF, confirm file downloads and row logged in `downloads` table.
17. [ ] **Reading Progress**: Advance to page 3+, exit reader, reopen `/reader/:id` and confirm it resumes at page 3+.
18. [ ] **Mobile Navigation**: Test at 375px width / Android Chrome; confirm bottom navigation bar and touch targets work smoothly.
19. [ ] **PWA Installation**: Confirm `manifest.webmanifest` & `sw.js` register cleanly and "Install App" prompt works in Chrome/Android.
20. [ ] **Unauthorized Access Protection**:
    - Confirm customer token cannot call `/api/admin/*` (`401`/`403`).
    - Confirm unpurchased user cannot call `/api/books/:id/read` or `/api/books/:id/download` (`403`).
    - Confirm `/uploads/books/<filename>.pdf` is NOT accessible via static HTTP (`404`).
