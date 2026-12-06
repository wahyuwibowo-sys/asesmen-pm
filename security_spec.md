# Security Specification — Sistem Asesmen Pembelajaran Mendalam SMKN 1 Sidayu Gresik

## 1. Data Invariants
1. **Authenticated & Verified Writes**: Tidak ada akses baca/tulis anonim ke koleksi aplikasi. Semua operasi tulis mewajibkan `request.auth != null && request.auth.token.email_verified == true`.
2. **Admin Bootstrap & Non-Escalation**: Hanya email terverifikasi admin utama (`wahyu.wibowo@smkn1sidayu.sch.id`, `ahmadwibowo62@guru.sma.belajar.id`) atau pemilik dokumen `/admins/{uid}` yang memiliki hak `admin`. Pengguna baru yang mendaftar melalui Google Sign-In pada `/accounts/{uid}` atau `/schoolUsers/{userId}` selalu dibatasi pada peran `murid` dan dilarang menetapkan peran `guru` atau `admin` sendiri.
3. **PII Isolation**: Data email pribadi diisolasi di `/accounts/{uid}` (hanya dibaca pemilik `uid` atau `admin`). NIP/NISN dan kata sandi lokal diisolasi di `/schoolUserSecrets/{userId}` (hanya dibaca dan dikelola oleh `admin`).
4. **Relational Integrity**: Pembuatan `/packages/{packageId}` mensyaratkan dokumen `/subjects/{subjectId}` eksis. Pembuatan `/attempts/{attemptId}` mensyaratkan dokumen `/packages/{packageId}` eksis dan `studentAuthUid == request.auth.uid` (kecuali admin).
5. **Terminal State Locking on Sumatif**: Setelah `stage3` (Ujian Sumatif) terkirim pada `/attempts/{attemptId}`, murid dilarang mengubah ulang isi `stage3` (`finalScore`, `autoScore`, `answers`); hanya `guru` atau `admin` yang dapat memperbarui nilai uraian atau komentar formatif.
6. **Secure List Queries**: Setiap aturan `allow list` mengevaluasi peran (`isAdmin()`/`isGuru()`) atau atribut `resource.data` (mis. `resource.data.status == 'aktif'` untuk paket murid, `resource.data.studentAuthUid == request.auth.uid` untuk percobaan murid).

## 2. Dirty Dozen Adversarial Payloads (Harus Menghasilkan `PERMISSION_DENIED`)
1. **Unauthenticated Read**: `GET /packages/pkg-inf-01` tanpa token `request.auth` -> ditolak.
2. **Unverified Email Write**: `CREATE /attempts/att-1` oleh akun dengan `email_verified: false` -> ditolak.
3. **Self-Assigned Admin Role**: `CREATE /accounts/uid-siswa` oleh siswa biasa dengan payload `{ role: 'admin' }` -> ditolak.
4. **Self-Assigned Guru Role**: `CREATE /schoolUsers/uid-siswa` oleh siswa dengan payload `{ role: 'guru' }` -> ditolak.
5. **Shadow Ghost Field Injection**: `CREATE /subjects/sub-x` dengan field tambahan tersembunyi `{ isVerified: true }` -> ditolak oleh `keys().hasOnly(...)`.
6. **ID Poisoning**: `CREATE /packages/invalid$id!with*spaces_over_128_chars...` -> ditolak oleh `isValidId(packageId)`.
7. **Cross-Student Grade Snooping (List/Get)**: Murid A melakukan `GET /attempts/att-murid-b` atau `LIST /attempts` tanpa filter `studentAuthUid == A` -> ditolak.
8. **Student Reading Draft Package**: Murid melakukan `GET /packages/pkg-draft` (`status: 'draf'`) -> ditolak.
9. **Student Tampering Sumatif Score Post-Submit**: Murid melakukan `UPDATE /attempts/att-1` mengubah `stage3.finalScore` setelah `stage3` sudah terisi -> ditolak oleh terminal state lock & `affectedKeys()`.
10. **Non-Admin Reading SchoolUserSecrets (PII/NIP/Password)**: Guru atau Murid melakukan `GET /schoolUserSecrets/usr-guru-1` -> ditolak.
11. **Forged Client Timestamp**: `CREATE /packages/pkg-new` dengan `syncedAt` berisi timestamp masa lalu/palsu yang bukan `request.time` -> ditolak.
12. **Orphan Attempt Creation**: `CREATE /attempts/att-orphan` dengan `packageId: 'pkg-tidak-ada'` -> ditolak oleh `exists(/databases/.../packages/...)`.
