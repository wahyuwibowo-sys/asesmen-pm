// server.ts
import "dotenv/config";
import express from "express";
import path2 from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
import { GoogleGenAI, Type } from "@google/genai";

// serverStore.ts
import crypto from "crypto";
import fs from "fs";
import { createRequire } from "module";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

// src/data/seedData.ts
var DEFAULT_SCHOOL_CLASSES = [
  "X TKJ 1",
  "X TKJ 2",
  "X APHPI 1",
  "X NKPI 1",
  "X TKR 1",
  "XI TKJ 1",
  "XI TKJ 2",
  "XI APHPI 1",
  "XI NKPI 1",
  "XI TKR 1",
  "XII TKJ 1",
  "XII TKJ 2",
  "XII APHPI 1",
  "XII NKPI 1",
  "XII TKR 1"
];
var CLASS_LIST_SUGGESTIONS = [
  ...DEFAULT_SCHOOL_CLASSES,
  "Semua Kelas X",
  "Semua Kelas XI",
  "Semua Kelas XII",
  "Semua Kelas"
];
var STANDARD_SMK_SUBJECTS = [
  {
    code: "PABP",
    name: "Pendidikan Agama dan Budi Pekerti",
    kelompok: "Umum",
    description: "Penguatan keimanan, ketakwaan, akhlak mulia, dan toleransi dalam kehidupan bermasyarakat dan dunia kerja."
  },
  {
    code: "PP",
    name: "Pendidikan Pancasila",
    kelompok: "Umum",
    description: "Penerapan nilai-nilai Pancasila, konstitusi, bhineka tunggal ika, dan kesadaran berbangsa."
  },
  {
    code: "BIND",
    name: "Bahasa Indonesia",
    kelompok: "Umum",
    description: "Literasi membaca, menyimak, menulis teks eksposisi, negosiasi, laporan hasil observasi, dan komunikasi profesional."
  },
  {
    code: "PJOK",
    name: "Pendidikan Jasmani, Olahraga, dan Kesehatan",
    kelompok: "Umum",
    description: "Kebugaran jasmani, keterampilan gerak olahraga, serta kesadaran kesehatan dan keselamatan kerja."
  },
  {
    code: "SEJ",
    name: "Sejarah",
    kelompok: "Umum",
    description: "Pemahaman kronologis sejarah Indonesia dan berpikir historis untuk membangun wawasan kebangsaan."
  },
  {
    code: "SBD",
    name: "Seni Budaya",
    kelompok: "Umum",
    description: "Apresiasi dan kreasi karya seni rupa, musik, tari, atau teater berbasis kearifan lokal."
  },
  {
    code: "BJAWA",
    name: "Bahasa Jawa",
    kelompok: "Muatan Lokal",
    description: "Penguasaan unggah-ungguh basa, aksara Jawa, dan pelestarian sastra budaya Jawa Timur."
  },
  {
    code: "MAT",
    name: "Matematika",
    kelompok: "Umum",
    description: "Barisan dan deret, aljabar, geometri, statistika, serta pemodelan matematika kontekstual SMK."
  },
  {
    code: "BING",
    name: "Bahasa Inggris",
    kelompok: "Umum",
    description: "Komunikasi lisan dan tulisan bahasa Inggris untuk konteks umum dan kejuruan (ESP)."
  },
  {
    code: "INF",
    name: "Informatika",
    kelompok: "Kejuruan & Umum",
    description: "Berpikir komputasional, algoritma, sistem komputer, jaringan, dan analisis data."
  },
  {
    code: "IPAS",
    name: "Projek Ilmu Pengetahuan Alam dan Sosial",
    kelompok: "Kejuruan",
    description: "Integrasi fenomena alam dan sosial melalui projek ilmiah terapan sesuai konteks keahlian SMK."
  },
  {
    code: "DDPK",
    name: "Dasar-dasar Program Keahlian",
    kelompok: "Kejuruan",
    description: "Pengenalan profesi, K3LH, proses bisnis, dan kompetensi dasar teknis program keahlian."
  },
  {
    code: "KK",
    name: "Mata Pelajaran Konsentrasi Keahlian",
    kelompok: "Kejuruan",
    description: "Kompetensi inti keahlian spesifik sesuai jurusan (TKJ, APHPI, NKPI, TKR, dan lainnya)."
  },
  {
    code: "KIK",
    name: "Kreativitas, Inovasi, dan Kewirausahaan",
    kelompok: "Kejuruan",
    description: "Perancangan produk/jasa inovatif, model bisnis, pemasaran, dan pengelolaan unit usaha."
  },
  {
    code: "MPP",
    name: "Mata Pelajaran Pilihan",
    kelompok: "Pilihan",
    description: "Pendalaman kompetensi lintas minat atau penguatan keahlian tambahan sesuai kebutuhan industri."
  },
  {
    code: "BK",
    name: "Bimbingan Konseling",
    kelompok: "Layanan Konseling",
    description: "Pengembangan pribadi, sosial, belajar, dan perencanaan karier murid SMK setelah lulus."
  },
  {
    code: "KKA",
    name: "Koding dan Kecerdasan Artifisial",
    kelompok: "Pilihan & Kejuruan",
    description: "Pemrograman terstruktur, logika komputasi, literasi data, dan pemanfaatan kecerdasan artifisial secara etis."
  }
];
var INITIAL_DATABASE = {
  version: 3,
  classes: [...DEFAULT_SCHOOL_CLASSES],
  school: {
    schoolName: "SMKN 1 Sidayu Gresik",
    address: "Jl. Raya Wadeng, Kec. Sidayu, Kab. Gresik, Jawa Timur 61153",
    academicYear: "2025/2026",
    semester: "Genap",
    principalName: "Drs. H. Sucipto, M.Pd.",
    principalNip: "19680412 199403 1 008",
    customLogoDataUrl: null
  },
  subjects: STANDARD_SMK_SUBJECTS.map((p) => ({
    id: `sub-${p.code.toLowerCase()}`,
    code: p.code,
    name: p.name,
    kelompok: p.kelompok,
    description: p.description
  })),
  users: [
    {
      id: "usr-admin",
      name: "Operator Akademik SMKN 1 Sidayu",
      username: "admin",
      password: "admin123",
      role: "admin",
      identityNumber: "ADM-001",
      createdAt: "2026-01-10T07:00:00.000Z"
    },
    {
      id: "usr-guru-1",
      name: "Nurul Hidayah, S.Kom.",
      username: "guru.ika",
      password: "guru123",
      role: "guru",
      identityNumber: "19910514 201903 2 012",
      subjectIds: ["sub-inf", "sub-kka"],
      createdAt: "2026-01-10T07:15:00.000Z"
    },
    {
      id: "usr-guru-2",
      name: "Ahmad Fauzi, S.Pd.",
      username: "guru.mat",
      password: "guru123",
      role: "guru",
      identityNumber: "19881103 201502 1 004",
      subjectIds: ["sub-mat"],
      createdAt: "2026-01-10T07:20:00.000Z"
    },
    {
      id: "usr-murid-1",
      name: "Rizky Pratama",
      username: "murid.rizky",
      password: "murid123",
      role: "murid",
      identityNumber: "0084512901",
      kelas: "X TKJ 1",
      createdAt: "2026-01-11T08:00:00.000Z"
    },
    {
      id: "usr-murid-2",
      name: "Siti Aisyah",
      username: "murid.siti",
      password: "murid123",
      role: "murid",
      identityNumber: "0084512902",
      kelas: "X TKJ 1",
      createdAt: "2026-01-11T08:05:00.000Z"
    },
    {
      id: "usr-murid-3",
      name: "Bagas Saputra",
      username: "murid.bagas",
      password: "murid123",
      role: "murid",
      identityNumber: "0084512903",
      kelas: "X APHPI 1",
      createdAt: "2026-01-11T08:10:00.000Z"
    }
  ],
  packages: [
    {
      id: "pkg-inf-01",
      subjectId: "sub-inf",
      teacherId: "usr-guru-1",
      kelasTarget: "X TKJ 1",
      topic: "Logika Algoritma & Berpikir Komputasional",
      learningObjectives: "Murid mampu memecah masalah kompleks (dekomposisi), mengenali pola, menyusun pseudocode/flowchart terstruktur, serta mengevaluasi efisiensi solusi algoritmik pada kasus nyata jaringan dan sistem digital.",
      durationMinutes: 30,
      token: "KKA2026",
      status: "aktif",
      createdAt: "2026-02-01T08:00:00.000Z",
      updatedAt: "2026-02-01T08:00:00.000Z",
      initialQuestions: [
        {
          id: "iq-1",
          prompt: "Ketika menghadapi permasalahan jaringan lab komputer yang lambat, langkah pertama berpikir komputasional yang paling tepat untuk memecah masalah menjadi bagian kecil (kabel, switch, router, perangkat) disebut...",
          options: [
            { id: "iq1-a", text: "Belum memahami konsep langkah pemecahan masalah komputasional", score: 1 },
            { id: "iq1-b", text: "Abstraksi \u2014 menyembunyikan detail teknis yang rumit", score: 2 },
            { id: "iq1-c", text: "Dekomposisi \u2014 memecah masalah besar menjadi sub-masalah terkelola", score: 3 }
          ]
        },
        {
          id: "iq-2",
          prompt: "Seberapa terbiasa Anda membaca dan menyusun diagram alir (flowchart) menggunakan simbol kondisi percabangan (diamond/belah ketupat)?",
          options: [
            { id: "iq2-a", text: "Baru mengenal simbol dasar mulai dan selesai saja", score: 1 },
            { id: "iq2-b", text: "Pernah membuat diagram alir sederhana tanpa percabangan majemuk", score: 2 },
            { id: "iq2-c", text: "Mampu menyusun diagram alir dengan percabangan IF-ELSE dan perulangan", score: 3 }
          ]
        },
        {
          id: "iq-3",
          prompt: 'Jika sebuah algoritma memiliki langkah perulangan "Ulangi selama status koneksi belum terhubung", struktur kontrol yang digunakan adalah...',
          options: [
            { id: "iq3-a", text: "Saya belum dapat membedakan struktur urutan dan perulangan", score: 1 },
            { id: "iq3-b", text: "Struktur percabangan satu arah", score: 2 },
            { id: "iq3-c", text: "Struktur perulangan bersyarat (Looping / While)", score: 3 }
          ]
        },
        {
          id: "iq-4",
          prompt: "Bagaimana pengalaman Anda dalam mengevaluasi kesalahan logika (debugging) pada sebuah urutan instruksi atau kode program?",
          options: [
            { id: "iq4-a", text: "Masih kesulitan menemukan baris instruksi yang keliru", score: 1 },
            { id: "iq4-b", text: "Bisa menemukan kesalahan sintaks, tetapi perlu panduan untuk kesalahan logika", score: 2 },
            { id: "iq4-c", text: "Mampu melakukan penelusuran alur (tracing) langkah demi langkah secara mandiri", score: 3 }
          ]
        }
      ],
      readinessRule: {
        dasarMaxPercent: 50,
        menengahMaxPercent: 80,
        dasarFeedback: "Kesiapan Awal Tingkat Dasar: Disarankan mempelajari kembali 4 pilar berpikir komputasional dan simbol dasar flowchart (Terminator, Proses, Keputusan) sebelum melangkah ke studi kasus.",
        menengahFeedback: "Kesiapan Awal Tingkat Menengah: Anda sudah memahami dasar dekomposisi dan alur logika. Fokuskan pendalaman pada perancangan percabangan bersyarat dan efisiensi algoritma.",
        lanjutFeedback: "Kesiapan Awal Tingkat Lanjut: Pemahaman awal Anda sangat baik! Anda siap merancang solusi algoritmik terstruktur untuk studi kasus kompleks dan membimbing rekan sejawat."
      },
      formative: {
        caseTitle: "Optimasi Antrean Praktikum & Peminjaman Perangkat Lab TKJ",
        caseScenario: "Laboratorium TKJ SMKN 1 Sidayu memiliki 36 unit komputer dan 10 set crimping tool untuk melayani 36 murid dalam satu sesi praktikum. Sering terjadi penumpukan murid di meja alat karena pencatatan peminjaman masih manual dan pengecekan kelayakan kabel LAN dilakukan satu per satu di akhir jam pelajaran, sehingga 15 menit terakhir selalu terbuang. Guru meminta Anda merancang alur logika sistem peminjaman dan pengecekan otomatis berbasis QR/ID Murid.",
        casePrompt: "Uraikan rancangan penyelesaian Anda menggunakan minimal 3 pilar berpikir komputasional (Dekomposisi, Pengenalan Pola, Abstraksi, dan Algoritma). Jelaskan juga kondisi percabangan (IF-ELSE) yang diperlukan jika alat dikembalikan dalam kondisi rusak atau terlambat.",
        checklistItems: [
          { id: "chk-1", text: "Saya mampu memecah masalah antrean lab menjadi komponen input, proses, dan output secara terstruktur." },
          { id: "chk-2", text: "Saya dapat membedakan data penting (ID murid, ID alat, status kelayakan) dari detail yang tidak relevan (abstraksi)." },
          { id: "chk-3", text: "Saya menyertakan logika percabangan (IF-ELSE) untuk menangani pengecualian kondisi alat." },
          { id: "chk-4", text: "Saya telah memeriksa ulang alur algoritma agar tidak terjadi jalan buntu (infinite loop atau deadlock)." }
        ],
        reflectionQuestions: [
          {
            id: "ref-1",
            question: "Bagian mana dari pemecahan studi kasus di atas yang paling menantang bagi Anda, dan strategi apa yang Anda gunakan untuk mengatasinya?"
          },
          {
            id: "ref-2",
            question: "Bagaimana konsep berpikir komputasional yang Anda pelajari hari ini dapat diterapkan pada pekerjaan teknisi jaringan atau kehidupan sehari-hari di Sidayu?"
          },
          {
            id: "ref-3",
            question: "Target perbaikan belajar apa yang ingin Anda capai sebelum mengerjakan Asesmen Sumatif?"
          }
        ]
      },
      sumatifQuestions: [
        {
          id: "sq-1",
          type: "pg",
          prompt: "Dalam penyusunan algoritma sistem peminjaman alat lab, proses menyaring informasi agar hanya mencatat NISN, kode alat, dan jam pinjam sambil mengabaikan warna baju murid termasuk penerapan pilar...",
          points: 20,
          options: [
            { id: "sq1-a", text: "Dekomposisi" },
            { id: "sq1-b", text: "Abstraksi" },
            { id: "sq1-c", text: "Pengenalan Pola" },
            { id: "sq1-d", text: "Iterasi Rekursif" }
          ],
          correctOptionId: "sq1-b"
        },
        {
          id: "sq-2",
          type: "pgk",
          prompt: "Pilih SEMUA pernyataan yang merupakan ciri-ciri algoritma yang baik dan tepat untuk diimplementasikan dalam sistem komputer! (Jawaban benar lebih dari satu)",
          points: 20,
          options: [
            { id: "sq2-a", text: "Memiliki titik berhenti (finiteness) setelah sejumlah langkah terbatas" },
            { id: "sq2-b", text: "Setiap langkah didefinisikan secara jelas dan tidak ambigu (definiteness)" },
            { id: "sq2-c", text: "Boleh menghasilkan keluaran acak meskipun masukannya identik setiap saat" },
            { id: "sq2-d", text: "Efektif sehingga setiap instruksi dasar dapat dijalankan secara logis" }
          ],
          correctOptionIds: ["sq2-a", "sq2-b", "sq2-d"]
        },
        {
          id: "sq-3",
          type: "bsm",
          prompt: "Tentukan apakah setiap pernyataan mengenai struktur kontrol dan pseudocode berikut bernilai BENAR atau SALAH:",
          points: 20,
          statements: [
            {
              id: "sq3-s1",
              text: "Simbol belah ketupat (diamond) pada flowchart digunakan untuk menyatakan pengambilan keputusan/percabangan kondisi.",
              isTrue: true
            },
            {
              id: "sq3-s2",
              text: "Perulangan FOR lebih tepat digunakan ketika jumlah iterasi sudah diketahui pasti sebelumnya (misalnya mengecek tepat 36 komputer).",
              isTrue: true
            },
            {
              id: "sq3-s3",
              text: "Pseudocode hanya dapat dijalankan langsung oleh prosesor tanpa perlu diterjemahkan ke bahasa pemrograman.",
              isTrue: false
            }
          ]
        },
        {
          id: "sq-4",
          type: "jodoh",
          prompt: "Jodohkan setiap pilar atau komponen berpikir komputasional di kolom kiri dengan deskripsi penerapannya yang tepat di kolom kanan:",
          points: 20,
          matchingPairs: [
            {
              id: "sq4-p1",
              leftText: "Dekomposisi",
              rightText: "Memecah masalah jaringan lambat menjadi pemeriksaan kabel, switch, dan router"
            },
            {
              id: "sq4-p2",
              leftText: "Pengenalan Pola",
              rightText: "Menemukan bahwa kemacetan alat selalu terjadi setiap 15 menit terakhir praktikum"
            },
            {
              id: "sq4-p3",
              leftText: "Percabangan IF-ELSE",
              rightText: "Menentukan aksi berbeda ketika alat kembali dalam kondisi baik vs rusak"
            }
          ]
        },
        {
          id: "sq-5",
          type: "uraian",
          prompt: 'Tuliskan pseudocode atau langkah algoritmik singkat untuk memeriksa suhu ruang server Lab TKJ: jika suhu > 28\xB0C maka nyalakan kipas pendingin dan kirim peringatan ke teknisi, jika suhu antara 20\xB0C\u201328\xB0C tampilkan "Status Normal", selain itu matikan kipas pendingin.',
          points: 20,
          keywords: ["if", "suhu", "28", "else", "kipas", "normal"],
          rubricHint: "Skor penuh bila memuat struktur kondisional lengkap (IF suhu > 28, ELSE IF suhu >= 20, ELSE) serta aksi keluaran yang sesuai untuk ketiga kondisi."
        }
      ]
    },
    {
      id: "pkg-mat-01",
      subjectId: "sub-mat",
      teacherId: "usr-guru-2",
      kelasTarget: "Semua Kelas X",
      topic: "Barisan dan Deret dalam Konteks Produksi & Perhitungan Teknis",
      learningObjectives: "Murid mampu memodelkan pola pertumbuhan atau penurunan tetap menggunakan barisan/deret aritmetika dan geometri untuk memprediksi kapasitas produksi serta estimasi biaya di dunia kerja SMK.",
      durationMinutes: 35,
      token: "MAT2026",
      status: "aktif",
      createdAt: "2026-02-03T09:00:00.000Z",
      updatedAt: "2026-02-03T09:00:00.000Z",
      initialQuestions: [
        {
          id: "mq-1",
          prompt: "Diketahui urutan bilangan: 12, 17, 22, 27, ... Berapakah selisih tetap (beda) antar suku berurutan tersebut?",
          options: [
            { id: "mq1-a", text: "Belum yakin cara menghitung selisih pola bilangan", score: 1 },
            { id: "mq1-b", text: "4", score: 2 },
            { id: "mq1-c", text: "5 (Barisan Aritmetika naik)", score: 3 }
          ]
        },
        {
          id: "mq-2",
          prompt: "Dalam dunia industri, penambahan produksi sebesar 10% setiap bulan merupakan contoh penerapan konsep...",
          options: [
            { id: "mq2-a", text: "Belum pernah membedakan aritmetika dan geometri", score: 1 },
            { id: "mq2-b", text: "Barisan Aritmetika dengan beda tetap", score: 2 },
            { id: "mq2-c", text: "Barisan Geometri dengan rasio r = 1,1", score: 3 }
          ]
        },
        {
          id: "mq-3",
          prompt: "Seberapa siap Anda menggunakan rumus suku ke-n (Un) dan jumlah n suku pertama (Sn) untuk menyelesaikan soal cerita kontekstual?",
          options: [
            { id: "mq3-a", text: "Masih memerlukan contoh langkah demi langkah dari awal", score: 1 },
            { id: "mq3-b", text: "Ingat rumusnya, namun terkadang keliru menentukan a, b, atau r dari soal cerita", score: 2 },
            { id: "mq3-c", text: "Siap memodelkan soal cerita menjadi rumus Un dan Sn secara mandiri", score: 3 }
          ]
        }
      ],
      readinessRule: {
        dasarMaxPercent: 50,
        menengahMaxPercent: 80,
        dasarFeedback: "Kesiapan Awal Tingkat Dasar: Tinjau kembali perbedaan pola penjumlahan tetap (beda b) dan perkalian tetap (rasio r) sebelum masuk ke pemodelan kasus.",
        menengahFeedback: "Kesiapan Awal Tingkat Menengah: Anda sudah mengenali pola dasar. Latih ketelitian dalam memetakan kalimat soal menjadi variabel a, b, r, dan n.",
        lanjutFeedback: "Kesiapan Awal Tingkat Lanjut: Penguasaan konsep barisan dan deret Anda sangat solid. Fokuskan pada validasi perhitungan efisiensi biaya pada studi kasus."
      },
      formative: {
        caseTitle: "Perencanaan Target Produksi Unit Usaha Sekolah (TEFA) SMKN 1 Sidayu",
        caseScenario: "Unit Teaching Factory (TEFA) jurusan APHPI dan TKJ berkolaborasi memasarkan paket produk olahan bandeng kemasan vakum dan layanan perakitan jaringan UMKM di Kecamatan Sidayu. Pada minggu ke-1, tim mampu memproduksi 40 paket. Karena peningkatan keterampilan kerja, target produksi dinaikkan secara tetap sebanyak 12 paket setiap minggu selama 8 minggu berturut-turut.",
        casePrompt: "Tentukan: (1) Banyaknya produksi pada minggu ke-8, dan (2) Total akumulasi paket yang diproduksi selama 8 minggu penuh. Jelaskan langkah pemodelan aritmetika yang Anda gunakan agar mudah dipahami oleh bagian keuangan TEFA.",
        checklistItems: [
          { id: "mchk-1", text: "Saya mampu mengidentifikasi suku pertama (a = 40) dan beda (b = 12) dari teks kasus." },
          { id: "mchk-2", text: "Saya membedakan dengan tepat kapan harus menghitung Un (produksi minggu ke-8) dan Sn (total 8 minggu)." },
          { id: "mchk-3", text: "Saya memeriksa kembali hasil perhitungan aritmetika agar bebas dari kesalahan hitung." }
        ],
        reflectionQuestions: [
          {
            id: "mref-1",
            question: "Mengapa kemampuan membedakan suku ke-n (Un) dan jumlah n suku (Sn) sangat penting dalam perencanaan usaha nyata?"
          },
          {
            id: "mref-2",
            question: "Bagian perhitungan mana yang paling perlu Anda perhatikan ketelitiannya saat ujian sumatif nanti?"
          }
        ]
      },
      sumatifQuestions: [
        {
          id: "msq-1",
          type: "pg",
          prompt: "Sebuah bengkel praktik menyiapkan rak penyimpanan kabel bertingkat. Rak paling atas memuat 15 gulung kabel, rak di bawahnya selalu bertambah 4 gulung dari rak di atasnya. Banyak gulung kabel pada rak ke-6 dari atas adalah...",
          points: 20,
          options: [
            { id: "msq1-a", text: "31 gulung" },
            { id: "msq1-b", text: "35 gulung" },
            { id: "msq1-c", text: "39 gulung" },
            { id: "msq1-d", text: "43 gulung" }
          ],
          correctOptionId: "msq1-b"
        },
        {
          id: "msq-2",
          type: "pgk",
          prompt: "Diketahui suatu barisan geometri memiliki suku pertama a = 3 dan rasio r = 2. Pilih SEMUA pernyataan yang benar mengenai barisan tersebut:",
          points: 20,
          options: [
            { id: "msq2-a", text: "Suku ke-4 barisan tersebut bernilai 24" },
            { id: "msq2-b", text: "Selisih antar suku selalu tetap sebesar 3" },
            { id: "msq2-c", text: "Jumlah 4 suku pertama (S4) adalah 45" },
            { id: "msq2-d", text: "Setiap suku diperoleh dengan mengalikan suku sebelumnya dengan 2" }
          ],
          correctOptionIds: ["msq2-a", "msq2-c", "msq2-d"]
        },
        {
          id: "msq-3",
          type: "bsm",
          prompt: "Evaluasilah kebenaran pernyataan tentang barisan dan deret berikut ini:",
          points: 20,
          statements: [
            {
              id: "msq3-s1",
              text: "Pada barisan aritmetika dengan beda negatif (b < 0), nilai suku-sukunya semakin mengecil seiring bertambahnya n.",
              isTrue: true
            },
            {
              id: "msq3-s2",
              text: "Deret aritmetika adalah perkalian berurutan seluruh suku pada barisan aritmetika.",
              isTrue: false
            },
            {
              id: "msq3-s3",
              text: "Jika rasio barisan geometri memenuhi 0 < r < 1, maka deret geometri tak hingganya bersifat konvergen.",
              isTrue: true
            }
          ]
        },
        {
          id: "msq-4",
          type: "jodoh",
          prompt: "Jodohkan rumus/istilah barisan dan deret berikut dengan fungsi perhitungannya yang tepat:",
          points: 20,
          matchingPairs: [
            {
              id: "msq4-p1",
              leftText: "Un = a + (n - 1)b",
              rightText: "Menentukan suku ke-n pada barisan aritmetika"
            },
            {
              id: "msq4-p2",
              leftText: "Sn = n/2 \xD7 (2a + (n - 1)b)",
              rightText: "Menghitung total akumulasi n suku pertama deret aritmetika"
            },
            {
              id: "msq4-p3",
              leftText: "Un = a \xD7 r^(n - 1)",
              rightText: "Menentukan suku ke-n pada barisan geometri"
            }
          ]
        },
        {
          id: "msq-5",
          type: "uraian",
          prompt: "Sebuah unit pengolahan ikan di Sidayu memproduksi 200 kg olahan pada bulan pertama, dan meningkat tetap 25 kg setiap bulan. Hitunglah total produksi selama 6 bulan pertama (S6) beserta langkah perhitungannya!",
          points: 20,
          keywords: ["200", "25", "1575", "s6"],
          rubricHint: "a = 200, b = 25, n = 6 -> S6 = (6/2) * (2*200 + 5*25) = 3 * 525 = 1575 kg."
        }
      ]
    }
  ],
  attempts: [
    {
      id: "att-seed-siti",
      packageId: "pkg-inf-01",
      studentId: "usr-murid-2",
      updatedAt: "2026-02-05T10:15:00.000Z",
      stage1: {
        completedAt: "2026-02-05T08:12:00.000Z",
        answers: {
          "iq-1": "iq1-c",
          "iq-2": "iq2-c",
          "iq-3": "iq3-c",
          "iq-4": "iq4-b"
        },
        score: 11,
        maxScore: 12,
        percent: 92,
        level: "Lanjut"
      },
      stage2: {
        completedAt: "2026-02-05T08:40:00.000Z",
        caseAnalysis: 'Dekomposisi: membagi sistem menjadi modul Peminjaman QR, Modul Pengecekan Kabel, dan Modul Pengembalian. Abstraksi: cukup menyimpan NISN, Kode Alat, Jam Pinjam, dan Status Pin. Percabangan IF-ELSE: IF status_kabel == "Rusak" THEN catat ke daftar perawatan dan blokir peminjaman ulang alat tersebut sampai diperbaiki teknisi.',
        checkedItemIds: ["chk-1", "chk-2", "chk-3", "chk-4"],
        reflectionAnswers: {
          "ref-1": "Merancang kondisi pengecualian ketika alat dikembalikan terlambat namun masih dipakai kelompok lain.",
          "ref-2": "Sangat membantu ketika melakukan troubleshooting koneksi LAN di bengkel TKJ agar lebih sistematis.",
          "ref-3": "Lebih teliti membaca operator logika AND/OR pada pseudocode."
        },
        teacherComment: "Analisis dekomposisi dan penanganan kondisi pengecualian sudah sangat runtut dan aplikatif. Pertahankan ketelitian!"
      },
      stage3: {
        startedAt: "2026-02-05T09:30:00.000Z",
        completedAt: "2026-02-05T09:51:00.000Z",
        answers: {
          "sq-1": "sq1-b",
          "sq-2": ["sq2-a", "sq2-b", "sq2-d"],
          "sq-3": { "sq3-s1": true, "sq3-s2": true, "sq3-s3": false },
          "sq-4": { "sq4-p1": "sq4-p1", "sq4-p2": "sq4-p2", "sq4-p3": "sq4-p3" },
          "sq-5": 'INPUT suhu\nIF suhu > 28 THEN\n  NYALAKAN kipas_pendingin\n  KIRIM peringatan_ke_teknisi\nELSE IF suhu >= 20 AND suhu <= 28 THEN\n  TAMPILKAN "Status Normal"\nELSE\n  MATIKAN kipas_pendingin\nEND IF'
        },
        autoScore: 100,
        finalScore: 100,
        maxScore: 100,
        tabViolations: 0,
        violationLogs: [],
        uraianScores: { "sq-5": 20 }
      }
    }
  ]
};

// serverStore.ts
var META_URL = typeof import.meta !== "undefined" ? import.meta.url : void 0;
var __dirname = META_URL ? path.dirname(fileURLToPath(META_URL)) : process.cwd();
var IS_VERCEL = Boolean(process.env.VERCEL);
var DATA_DIR = IS_VERCEL ? path.join(os.tmpdir(), "deep-assessment-data") : path.resolve(__dirname, ".data");
var STORE_FILE = path.resolve(DATA_DIR, "runtime-store.json");
var FIREBASE_CONFIG_FILE = path.resolve(__dirname, "firebase-applet-config.json");
function getFirebaseApiKey() {
  if (META_URL) {
    try {
      const localRequire = createRequire(META_URL);
      const parsed = localRequire("./firebase-applet-config.json");
      if (parsed?.apiKey) return parsed.apiKey;
    } catch {
    }
  }
  for (const filePath of [
    FIREBASE_CONFIG_FILE,
    path.resolve(process.cwd(), "firebase-applet-config.json")
  ]) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw);
        if (parsed?.apiKey) return parsed.apiKey;
      }
    } catch {
    }
  }
  return "";
}
function deriveFallbackSessionSecret() {
  const seed = `${process.env.GEMINI_API_KEY || ""}:${getFirebaseApiKey()}:smkn1-sidayu-session-v1`;
  return crypto.createHash("sha256").update(seed).digest("hex");
}
var SESSION_SECRET = process.env.SESSION_SECRET || deriveFallbackSessionSecret();
var SESSION_TTL_MS = 1e3 * 60 * 60 * 12;
var BOOTSTRAPPED_ADMIN_EMAIL = "ahmadwibowo62@guru.sma.belajar.id";
function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(plain, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
function sanitizeUserPublic(u) {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    password: "",
    role: u.role,
    kelas: u.kelas,
    subjectIds: u.subjectIds,
    createdAt: u.createdAt
  };
}
function createInitialStore() {
  const passwordHashes = {};
  const users = INITIAL_DATABASE.users.map((u) => {
    if (u.role !== "admin" && u.password) {
      passwordHashes[u.id] = hashPassword(u.password);
    }
    return sanitizeUserPublic(u);
  });
  return {
    version: INITIAL_DATABASE.version,
    school: { ...INITIAL_DATABASE.school },
    classes: [...INITIAL_DATABASE.classes || DEFAULT_SCHOOL_CLASSES],
    users,
    passwordHashes,
    subjects: [...INITIAL_DATABASE.subjects],
    packages: [...INITIAL_DATABASE.packages],
    attempts: [...INITIAL_DATABASE.attempts],
    adminEmails: [BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()],
    dirty: {
      classes: false,
      subjectIds: [],
      packageIds: [],
      deletedPackageIds: [],
      attemptIds: []
    }
  };
}
function loadStore() {
  try {
    if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
      throw new Error("Invalid store file path.");
    }
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.subjects)) {
        return {
          ...createInitialStore(),
          ...parsed,
          dirty: parsed.dirty || {
            classes: false,
            subjectIds: [],
            packageIds: [],
            deletedPackageIds: [],
            attemptIds: []
          }
        };
      }
    }
  } catch (err) {
    console.warn("Initializing fresh server runtime store:", err);
  }
  return createInitialStore();
}
var store = loadStore();
function persistStore() {
  try {
    if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) return;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch (err) {
    console.warn("Failed to persist server store:", err);
  }
}
function createSessionToken(user) {
  const payload = {
    userId: user.id,
    username: user.username,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.userId || !parsed.role || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
async function verifyFirebaseAdminIdToken(idToken) {
  const apiKey = getFirebaseApiKey();
  if (!apiKey || !idToken) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken })
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const u = data.users?.[0];
    if (!u || !u.localId || !u.email || !u.emailVerified) return null;
    const lowerEmail = u.email.toLowerCase();
    if (!store.adminEmails.includes(lowerEmail) && lowerEmail !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      return null;
    }
    return { uid: u.localId, email: lowerEmail };
  } catch {
    return null;
  }
}
function authenticateSchoolUser(usernameInput, passwordInput, roleFilter) {
  const cleanUsername = usernameInput.trim().toLowerCase();
  const matched = store.users.find((u) => u.username.toLowerCase() === cleanUsername);
  if (!matched) {
    return {
      status: 401,
      error: "Username tidak terdaftar. Hubungi Admin sekolah untuk pembuatan akun."
    };
  }
  if (matched.role === "admin") {
    return {
      status: 403,
      error: "Akun Admin wajib masuk menggunakan Email Google pada tab Admin Sekolah."
    };
  }
  if (roleFilter && roleFilter !== "semua" && matched.role !== roleFilter) {
    const label = matched.role === "guru" ? "Guru Mapel" : "Murid";
    return {
      status: 403,
      error: `Akun "${matched.username}" terdaftar sebagai ${label}.`
    };
  }
  const storedHash = store.passwordHashes[matched.id];
  if (!storedHash || !verifyPassword(passwordInput, storedHash)) {
    return {
      status: 401,
      error: "Kata sandi tidak sesuai. Periksa kembali kata sandi Anda."
    };
  }
  return { user: sanitizeUserPublic(matched) };
}
function getScopedDatabaseForUser(session) {
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) return null;
  if (user.role === "guru") {
    return {
      version: store.version,
      school: store.school,
      classes: store.classes,
      users: store.users.map(sanitizeUserPublic),
      subjects: store.subjects,
      packages: store.packages,
      attempts: store.attempts
    };
  }
  if (user.role === "murid") {
    return {
      version: store.version,
      school: store.school,
      classes: store.classes,
      users: store.users.filter((u) => u.role === "guru" || u.id === user.id).map(sanitizeUserPublic),
      subjects: store.subjects,
      packages: store.packages.filter((p) => p.status === "aktif"),
      attempts: store.attempts.filter((a) => a.studentId === user.id)
    };
  }
  return null;
}
function addClassInStore(className) {
  const clean = className.trim().slice(0, 60);
  if (!clean || clean.toLowerCase().includes("semua")) return store.classes;
  if (!store.classes.some((c) => c.toLowerCase() === clean.toLowerCase())) {
    store.classes = [...store.classes, clean];
    store.dirty.classes = true;
    persistStore();
  }
  return store.classes;
}
function saveSubjectInStore(sub, teacherId) {
  const existingIdx = store.subjects.findIndex(
    (s) => s.id === sub.id || s.name.toLowerCase() === sub.name.trim().toLowerCase()
  );
  let savedSub = sub;
  if (existingIdx >= 0) {
    savedSub = store.subjects[existingIdx];
  } else {
    store.subjects = [...store.subjects, sub];
    if (!store.dirty.subjectIds.includes(sub.id)) {
      store.dirty.subjectIds.push(sub.id);
    }
  }
  if (teacherId) {
    store.users = store.users.map((u) => {
      if (u.id !== teacherId || u.role !== "guru") return u;
      const curIds = u.subjectIds || [];
      if (curIds.includes(savedSub.id)) return u;
      return { ...u, subjectIds: [...curIds, savedSub.id] };
    });
  }
  persistStore();
  return { subject: savedSub, users: store.users.map(sanitizeUserPublic) };
}
function savePackageInStore(pkg, session) {
  const existing = store.packages.find((p) => p.id === pkg.id);
  if (existing && session.role === "guru" && existing.teacherId !== session.userId) {
    return { ok: false, status: 403, error: "Anda tidak memiliki akses mengubah paket guru lain." };
  }
  const safePkg = {
    ...pkg,
    teacherId: existing ? existing.teacherId : session.userId,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  store.packages = existing ? store.packages.map((p) => p.id === safePkg.id ? safePkg : p) : [...store.packages, safePkg];
  store.dirty.deletedPackageIds = store.dirty.deletedPackageIds.filter((id) => id !== safePkg.id);
  if (!store.dirty.packageIds.includes(safePkg.id)) {
    store.dirty.packageIds.push(safePkg.id);
  }
  persistStore();
  return { ok: true, package: safePkg };
}
function deletePackageInStore(pkgId, session) {
  const existing = store.packages.find((p) => p.id === pkgId);
  if (!existing) return { ok: true };
  if (session.role === "guru" && existing.teacherId !== session.userId) {
    return { ok: false, status: 403, error: "Anda tidak memiliki akses menghapus paket guru lain." };
  }
  store.packages = store.packages.filter((p) => p.id !== pkgId);
  store.dirty.packageIds = store.dirty.packageIds.filter((id) => id !== pkgId);
  if (!store.dirty.deletedPackageIds.includes(pkgId)) {
    store.dirty.deletedPackageIds.push(pkgId);
  }
  persistStore();
  return { ok: true };
}
function saveAttemptInStore(attempt, session) {
  const existing = store.attempts.find((a) => a.id === attempt.id);
  if (session.role === "murid") {
    if (attempt.studentId !== session.userId || existing && existing.studentId !== session.userId) {
      return { ok: false, status: 403, error: "Tidak dapat menyimpan asesmen atas nama murid lain." };
    }
    if (existing?.stage3?.completedAt) {
      return {
        ok: false,
        status: 409,
        error: "Ujian sumatif sudah terkirim dan terkunci."
      };
    }
    const safeAttempt = {
      ...attempt,
      studentId: session.userId,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    store.attempts = existing ? store.attempts.map((a) => a.id === safeAttempt.id ? safeAttempt : a) : [...store.attempts, safeAttempt];
    if (!store.dirty.attemptIds.includes(safeAttempt.id)) {
      store.dirty.attemptIds.push(safeAttempt.id);
    }
    persistStore();
    return { ok: true, attempt: safeAttempt };
  }
  if (session.role === "guru") {
    if (!existing) {
      return { ok: false, status: 404, error: "Data pengerjaan murid tidak ditemukan." };
    }
    const updatedAttempt = {
      ...existing,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      stage2: attempt.stage2 ? {
        ...existing.stage2 || attempt.stage2,
        teacherComment: attempt.stage2.teacherComment
      } : existing.stage2,
      stage3: attempt.stage3 && existing.stage3 ? {
        ...existing.stage3,
        finalScore: attempt.stage3.finalScore,
        uraianScores: attempt.stage3.uraianScores
      } : existing.stage3
    };
    store.attempts = store.attempts.map((a) => a.id === updatedAttempt.id ? updatedAttempt : a);
    if (!store.dirty.attemptIds.includes(updatedAttempt.id)) {
      store.dirty.attemptIds.push(updatedAttempt.id);
    }
    persistStore();
    return { ok: true, attempt: updatedAttempt };
  }
  return { ok: false, status: 403, error: "Peran tidak diizinkan." };
}
function pullDirtyChangesAndPushAdminSnapshot(adminDb) {
  const dirtySubjects = store.subjects.filter((s) => store.dirty.subjectIds.includes(s.id));
  const dirtyPackages = store.packages.filter((p) => store.dirty.packageIds.includes(p.id));
  const dirtyDeletedPackageIds = [...store.dirty.deletedPackageIds];
  const dirtyAttempts = store.attempts.filter((a) => store.dirty.attemptIds.includes(a.id));
  const dirtyClasses = store.dirty.classes ? [...store.classes] : null;
  const nextHashes = { ...store.passwordHashes };
  const nextUsers = (adminDb.users || []).map((u) => {
    if (u.role !== "admin" && u.password) {
      nextHashes[u.id] = hashPassword(u.password);
    } else if (u.role !== "admin" && !nextHashes[u.id]) {
      const seedMatch = INITIAL_DATABASE.users.find((su) => su.id === u.id);
      if (seedMatch?.password) {
        nextHashes[u.id] = hashPassword(seedMatch.password);
      }
    }
    return sanitizeUserPublic(u);
  });
  const mergedSubjectsMap = new Map((adminDb.subjects || []).map((s) => [s.id, s]));
  for (const s of dirtySubjects) mergedSubjectsMap.set(s.id, s);
  const mergedPackagesMap = new Map((adminDb.packages || []).map((p) => [p.id, p]));
  for (const p of dirtyPackages) mergedPackagesMap.set(p.id, p);
  for (const delId of dirtyDeletedPackageIds) mergedPackagesMap.delete(delId);
  const mergedAttemptsMap = new Map((adminDb.attempts || []).map((a) => [a.id, a]));
  for (const a of dirtyAttempts) mergedAttemptsMap.set(a.id, a);
  const mergedClasses = Array.from(
    /* @__PURE__ */ new Set([
      ...adminDb.classes && adminDb.classes.length > 0 ? adminDb.classes : DEFAULT_SCHOOL_CLASSES,
      ...dirtyClasses || []
    ])
  );
  store = {
    ...store,
    version: adminDb.version || store.version,
    school: adminDb.school || store.school,
    classes: mergedClasses,
    users: nextUsers,
    passwordHashes: nextHashes,
    subjects: Array.from(mergedSubjectsMap.values()),
    packages: Array.from(mergedPackagesMap.values()),
    attempts: Array.from(mergedAttemptsMap.values()),
    dirty: {
      classes: false,
      subjectIds: [],
      packageIds: [],
      deletedPackageIds: [],
      attemptIds: []
    }
  };
  persistStore();
  return {
    dirtySubjects,
    dirtyPackages,
    dirtyDeletedPackageIds,
    dirtyAttempts,
    dirtyClasses
  };
}

// server.ts
var META_URL2 = typeof import.meta !== "undefined" ? import.meta.url : void 0;
var __dirname2 = META_URL2 ? path2.dirname(fileURLToPath2(META_URL2)) : process.cwd();
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY belum dikonfigurasi pada panel Secrets/Environment server."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function clampCounts(counts, fallbackPg = 0) {
  return {
    pg: Math.min(20, Math.max(0, Math.floor(Number(counts?.pg ?? fallbackPg) || 0))),
    pgk: Math.min(10, Math.max(0, Math.floor(Number(counts?.pgk ?? 0) || 0))),
    bsm: Math.min(10, Math.max(0, Math.floor(Number(counts?.bsm ?? 0) || 0))),
    jodoh: Math.min(10, Math.max(0, Math.floor(Number(counts?.jodoh ?? 0) || 0))),
    uraian: Math.min(10, Math.max(0, Math.floor(Number(counts?.uraian ?? 0) || 0)))
  };
}
function sanitizeBucketItems(rawList, forcedType, defaultPoints) {
  if (!Array.isArray(rawList)) return [];
  return rawList.filter((item) => Boolean(item && typeof item === "object")).map((item) => ({
    ...item,
    type: forcedType,
    prompt: typeof item.prompt === "string" && item.prompt.trim() ? item.prompt.trim() : `Pertanyaan ${forcedType.toUpperCase()}`,
    points: Math.max(1, Math.round(Number(item.points) || defaultPoints))
  }));
}
function rebalanceSumatifPoints(items) {
  if (items.length === 0) return items;
  const weightByType = {
    pg: 10,
    pgk: 12,
    bsm: 12,
    jodoh: 14,
    uraian: 18
  };
  const weights = items.map((it) => weightByType[it.type || "pg"] || 10);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || items.length;
  let running = 0;
  return items.map((it, idx) => {
    if (idx === items.length - 1) {
      return { ...it, points: Math.max(1, 100 - running) };
    }
    const pts = Math.max(1, Math.round(weights[idx] / totalWeight * 100));
    running += pts;
    return { ...it, points: pts };
  });
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function parseGeminiError(err) {
  let statusCode = 500;
  let statusText = "INTERNAL";
  let rawMessage = err instanceof Error ? err.message : "Terjadi kesalahan saat menghubungi layanan generatif.";
  const errObj = err;
  if (errObj && typeof errObj.status === "number") statusCode = errObj.status;
  else if (errObj && typeof errObj.code === "number") statusCode = errObj.code;
  const jsonStart = rawMessage.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart));
      if (parsed?.error) {
        if (typeof parsed.error.code === "number") statusCode = parsed.error.code;
        if (parsed.error.status) statusText = parsed.error.status;
        if (parsed.error.message) rawMessage = parsed.error.message;
      }
    } catch {
    }
  }
  const lower = rawMessage.toLowerCase();
  const is503 = statusCode === 503 || statusText === "UNAVAILABLE" || lower.includes("high demand") || lower.includes("unavailable") || lower.includes("overloaded");
  const is429 = statusCode === 429 || statusText === "RESOURCE_EXHAUSTED" || lower.includes("rate limit") || lower.includes("quota");
  const isTransient = is503 || is429 || statusCode === 500 || statusCode === 502 || statusCode === 504 || lower.includes("econnreset") || lower.includes("etimedout") || lower.includes("fetch failed");
  if (is503) statusCode = 503;
  else if (is429) statusCode = 429;
  return {
    statusCode,
    statusText: is503 ? "UNAVAILABLE" : is429 ? "RESOURCE_EXHAUSTED" : statusText,
    message: rawMessage,
    retryable: isTransient
  };
}
async function generateWithRetryAndFallback(ai, prompt, responseSchema) {
  const attempts = [
    { model: "gemini-4-hydrogen", delayMs: 0 },
    { model: "gemini-4-hydrogen", delayMs: 900 },
    { model: "gemini-4-hydrogen", delayMs: 2200 },
    { model: "gemini-3.1-flash-lite", delayMs: 800 },
    { model: "gemini-3.1-flash-lite", delayMs: 1800 }
  ];
  let lastErr;
  for (let i = 0; i < attempts.length; i++) {
    const { model, delayMs } = attempts[i];
    if (delayMs > 0) {
      const jitter = Math.floor(Math.random() * 350);
      await sleep(delayMs + jitter);
    }
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: "Anda menghasilkan JSON valid sesuai skema untuk platform asesmen pembelajaran mendalam SMK Indonesia. Seluruh konten berkualitas pedagogis tinggi, kontekstual, dan bebas dari kata diagnostik.",
          responseMimeType: "application/json",
          responseSchema
        }
      });
      return { response, modelUsed: model };
    } catch (err) {
      lastErr = err;
      const parsed = parseGeminiError(err);
      console.warn(
        `Gemini attempt ${i + 1}/${attempts.length} (${model}) failed [${parsed.statusCode} ${parsed.statusText}]: ${parsed.message}`
      );
      if (!parsed.retryable) {
        throw err;
      }
    }
  }
  throw lastErr;
}
function extractBearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return "";
  return header.slice(7).trim();
}
function requireSchoolSession(req, res) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Sesi masuk diperlukan." });
    return null;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: "Sesi tidak valid atau telah berakhir. Silakan masuk kembali." });
    return null;
  }
  return session;
}
function createApiApp() {
  const app2 = express();
  app2.use(express.json({ limit: "3mb" }));
  app2.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });
  app2.post("/api/auth/login", (req, res) => {
    const body = req.body || {};
    if (typeof body.username !== "string" || typeof body.password !== "string") {
      res.status(400).json({ error: "Username dan kata sandi wajib berupa teks." });
      return;
    }
    const result = authenticateSchoolUser(
      body.username,
      body.password,
      typeof body.roleFilter === "string" ? body.roleFilter : void 0
    );
    if (result.error || !result.user) {
      res.status(result.status || 401).json({ error: result.error || "Gagal masuk." });
      return;
    }
    const token = createSessionToken(result.user);
    const scopedDb = getScopedDatabaseForUser({
      userId: result.user.id,
      username: result.user.username,
      role: result.user.role,
      exp: Date.now() + 6e4
    });
    res.json({
      token,
      user: result.user,
      db: scopedDb
    });
  });
  app2.get("/api/data/state", (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    const scopedDb = getScopedDatabaseForUser(session);
    if (!scopedDb) {
      res.status(404).json({ error: "Profil pengguna tidak ditemukan." });
      return;
    }
    res.json({ db: scopedDb });
  });
  app2.post("/api/data/classes", (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    if (session.role !== "guru" && session.role !== "admin") {
      res.status(403).json({ error: "Hanya Guru atau Admin yang dapat menambah kelas." });
      return;
    }
    const className = typeof req.body?.className === "string" ? req.body.className : "";
    const classes = addClassInStore(className);
    res.json({ classes });
  });
  app2.post("/api/data/subjects", (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    if (session.role !== "guru" && session.role !== "admin") {
      res.status(403).json({ error: "Hanya Guru atau Admin yang dapat menambah mata pelajaran." });
      return;
    }
    const subject = req.body?.subject;
    if (!subject || typeof subject.id !== "string" || typeof subject.name !== "string") {
      res.status(400).json({ error: "Data mata pelajaran tidak valid." });
      return;
    }
    const out = saveSubjectInStore(subject, session.role === "guru" ? session.userId : void 0);
    res.json(out);
  });
  app2.put("/api/data/packages/:id", (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    if (session.role !== "guru" && session.role !== "admin") {
      res.status(403).json({ error: "Hanya Guru atau Admin yang dapat menyimpan paket asesmen." });
      return;
    }
    const pkg = req.body?.pkg;
    if (!pkg || pkg.id !== req.params.id || typeof pkg.topic !== "string") {
      res.status(400).json({ error: "Payload paket asesmen tidak valid." });
      return;
    }
    const saved = savePackageInStore(pkg, session);
    if (!saved.ok) {
      res.status(saved.status || 403).json({ error: saved.error });
      return;
    }
    res.json({ package: saved.package });
  });
  app2.delete("/api/data/packages/:id", (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    if (session.role !== "guru" && session.role !== "admin") {
      res.status(403).json({ error: "Hanya Guru atau Admin yang dapat menghapus paket asesmen." });
      return;
    }
    const del = deletePackageInStore(req.params.id, session);
    if (!del.ok) {
      res.status(del.status || 403).json({ error: del.error });
      return;
    }
    res.json({ ok: true });
  });
  app2.put("/api/data/attempts/:id", (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    const attempt = req.body?.attempt;
    if (!attempt || attempt.id !== req.params.id || typeof attempt.packageId !== "string") {
      res.status(400).json({ error: "Payload pengerjaan murid tidak valid." });
      return;
    }
    const saved = saveAttemptInStore(attempt, session);
    if (!saved.ok) {
      res.status(saved.status || 403).json({ error: saved.error });
      return;
    }
    res.json({ attempt: saved.attempt });
  });
  app2.post("/api/sync/admin-reconcile", async (req, res) => {
    const idToken = extractBearerToken(req);
    const verifiedAdmin = await verifyFirebaseAdminIdToken(idToken);
    if (!verifiedAdmin) {
      res.status(401).json({ error: "Token Firebase Admin tidak valid atau belum terverifikasi." });
      return;
    }
    const adminDb = req.body?.db;
    if (!adminDb || !Array.isArray(adminDb.users) || !Array.isArray(adminDb.subjects)) {
      res.status(400).json({ error: "Snapshot database sekolah tidak lengkap." });
      return;
    }
    const dirty = pullDirtyChangesAndPushAdminSnapshot(adminDb);
    res.json({ ok: true, dirty });
  });
  app2.post("/api/generate-assessment", async (req, res) => {
    try {
      const token = extractBearerToken(req);
      const schoolSession = token ? verifySessionToken(token) : null;
      const isSchoolGuruOrAdmin = Boolean(schoolSession && (schoolSession.role === "guru" || schoolSession.role === "admin"));
      const isFirebaseAdmin = !isSchoolGuruOrAdmin && token ? Boolean(await verifyFirebaseAdminIdToken(token)) : false;
      if (!isSchoolGuruOrAdmin && !isFirebaseAdmin) {
        res.status(401).json({
          error: "Sesi Guru atau Admin diperlukan untuk menggunakan Generator Soal TP."
        });
        return;
      }
      const body = req.body || {};
      const subjectName = String(body.subjectName || "").trim();
      const kelasTarget = String(body.kelasTarget || "X SMK").trim();
      const topic = String(body.topic || "").trim();
      const learningObjectives = String(body.learningObjectives || "").trim();
      const difficulty = String(body.difficulty || "Menengah & Kontekstual SMK").trim();
      if (!learningObjectives || learningObjectives.length < 8) {
        res.status(400).json({
          error: "Tujuan Pembelajaran (TP) wajib diisi minimal 8 karakter agar soal yang dihasilkan relevan."
        });
        return;
      }
      const includeInitial = body.includeInitial !== false;
      const includeFormative = body.includeFormative !== false;
      const includeSumatif = body.includeSumatif !== false;
      const awalPgTotal = includeInitial ? Math.min(15, Math.max(1, Math.floor(Number(body.initialCounts?.pg ?? body.initialCount) || 3))) : 0;
      const sumatifCounts = includeSumatif ? clampCounts(body.sumatifCounts ?? { pg: 2, pgk: 1, bsm: 1, jodoh: 1, uraian: 1 }) : { pg: 0, pgk: 0, bsm: 0, jodoh: 0, uraian: 0 };
      const ai = getAiClient();
      const prompt = `Anda adalah ahli perancang asesmen Kurikulum Merdeka SMK dan Pembelajaran Mendalam (Deep Learning: Memahami, Mengaplikasi, Merefleksi) di SMKN 1 Sidayu Gresik.
PENTING: Jangan pernah menggunakan kata "diagnostik" pada teks apa pun; selalu gunakan istilah "asesmen awal" atau "pemetaan awal".

Buatkan instrumen asesmen lengkap dalam Bahasa Indonesia baku yang komunikatif sesuai identitas berikut:
- Mata Pelajaran: ${subjectName || "Mata Pelajaran SMK"}
- Kelas / Fase: ${kelasTarget}
- Topik / Materi: ${topic || "Sesuai Tujuan Pembelajaran"}
- Tujuan Pembelajaran (TP): ${learningObjectives}
- Tingkat Kedalaman & Konteks: ${difficulty}

ATURAN JUMLAH ITEM PER ARRAY JSON (HARUS PERSIS TEPAT SESUAI ANGKA):
1. initialPgQuestions: ${awalPgTotal > 0 ? `WAJIB berisi TEPAT ${awalPgTotal} soal Pilihan Ganda (type: "pg"), masing-masing memiliki 4 opsi string di field options dan correctIndex 0..3.` : "WAJIB array kosong []."}
   ${includeInitial ? "readinessRule: sertakan batas persentase (dasarMaxPercent misal 50, menengahMaxPercent misal 80) dan umpan balik konkret untuk kategori Dasar, Menengah, dan Lanjut." : ""}
2. formative: ${includeFormative ? "wajib sertakan 1 skenario Studi Kasus kontekstual dunia kerja/SMK (caseTitle, caseScenario, casePrompt), 3-4 butir Ceklis Penilaian Diri (checklistItems), dan 2-3 Pertanyaan Jurnal Refleksi metakognitif (reflectionQuestions)." : "isi string kosong dan array kosong pada semua field."}
3. sumatifPgQuestions: ${sumatifCounts.pg > 0 ? `WAJIB berisi TEPAT ${sumatifCounts.pg} soal Pilihan Ganda (type: "pg") dengan 4 opsi string di options dan correctIndex 0..3.` : "WAJIB array kosong []."}
4. sumatifPgkQuestions: ${sumatifCounts.pgk > 0 ? `WAJIB berisi TEPAT ${sumatifCounts.pgk} soal Pilihan Ganda Kompleks (type: "pgk") dengan 4 opsi string di options dan correctIndices berisi 2 atau 3 indeks jawaban benar.` : "WAJIB array kosong []."}
5. sumatifBsmQuestions: ${sumatifCounts.bsm > 0 ? `WAJIB berisi TEPAT ${sumatifCounts.bsm} soal Benar/Salah Majemuk (type: "bsm") masing-masing berisi 3 pernyataan di field statements dengan text dan isTrue boolean.` : "WAJIB array kosong []."}
6. sumatifJodohQuestions: ${sumatifCounts.jodoh > 0 ? `WAJIB berisi TEPAT ${sumatifCounts.jodoh} soal Menjodohkan (type: "jodoh") masing-masing berisi 3-4 pasangan pada field matchingPairs dengan leftText dan rightText.` : "WAJIB array kosong []."}
7. sumatifUraianQuestions: ${sumatifCounts.uraian > 0 ? `WAJIB berisi TEPAT ${sumatifCounts.uraian} soal Uraian (type: "uraian") dengan keywords array 3-5 kata kunci dan rubricHint.` : "WAJIB array kosong []."}`;
      const questionItemSchema = {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, description: "Harus salah satu: pg, pgk, bsm, jodoh, uraian" },
          prompt: { type: Type.STRING },
          points: { type: Type.INTEGER },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          correctIndex: { type: Type.INTEGER },
          correctIndices: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER }
          },
          statements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                isTrue: { type: Type.BOOLEAN }
              },
              required: ["text", "isTrue"]
            }
          },
          matchingPairs: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                leftText: { type: Type.STRING },
                rightText: { type: Type.STRING }
              },
              required: ["leftText", "rightText"]
            }
          },
          keywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          rubricHint: { type: Type.STRING }
        },
        required: ["type", "prompt", "points"]
      };
      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          initialPgQuestions: {
            type: Type.ARRAY,
            items: questionItemSchema
          },
          readinessRule: {
            type: Type.OBJECT,
            properties: {
              dasarMaxPercent: { type: Type.INTEGER },
              menengahMaxPercent: { type: Type.INTEGER },
              dasarFeedback: { type: Type.STRING },
              menengahFeedback: { type: Type.STRING },
              lanjutFeedback: { type: Type.STRING }
            },
            required: [
              "dasarMaxPercent",
              "menengahMaxPercent",
              "dasarFeedback",
              "menengahFeedback",
              "lanjutFeedback"
            ]
          },
          formative: {
            type: Type.OBJECT,
            properties: {
              caseTitle: { type: Type.STRING },
              caseScenario: { type: Type.STRING },
              casePrompt: { type: Type.STRING },
              checklistItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              reflectionQuestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: [
              "caseTitle",
              "caseScenario",
              "casePrompt",
              "checklistItems",
              "reflectionQuestions"
            ]
          },
          sumatifPgQuestions: { type: Type.ARRAY, items: questionItemSchema },
          sumatifPgkQuestions: { type: Type.ARRAY, items: questionItemSchema },
          sumatifBsmQuestions: { type: Type.ARRAY, items: questionItemSchema },
          sumatifJodohQuestions: { type: Type.ARRAY, items: questionItemSchema },
          sumatifUraianQuestions: { type: Type.ARRAY, items: questionItemSchema }
        },
        required: [
          "initialPgQuestions",
          "readinessRule",
          "formative",
          "sumatifPgQuestions",
          "sumatifPgkQuestions",
          "sumatifBsmQuestions",
          "sumatifJodohQuestions",
          "sumatifUraianQuestions"
        ]
      };
      const { response, modelUsed } = await generateWithRetryAndFallback(ai, prompt, responseSchema);
      const rawText = (response.text || "").trim();
      if (!rawText) {
        res.status(502).json({
          error: "Model AI mengembalikan respons kosong. Silakan coba generate ulang.",
          retryable: true
        });
        return;
      }
      const rawParsed = JSON.parse(rawText);
      const bucketSpecs = [
        { key: "initialPgQuestions", forcedType: "pg", expected: awalPgTotal, defaultPoints: 10, label: "Asesmen Awal (PG)" },
        { key: "sumatifPgQuestions", forcedType: "pg", expected: sumatifCounts.pg, defaultPoints: 15, label: "Sumatif PG" },
        { key: "sumatifPgkQuestions", forcedType: "pgk", expected: sumatifCounts.pgk, defaultPoints: 15, label: "Sumatif PG Kompleks" },
        { key: "sumatifBsmQuestions", forcedType: "bsm", expected: sumatifCounts.bsm, defaultPoints: 15, label: "Sumatif Benar/Salah Majemuk" },
        { key: "sumatifJodohQuestions", forcedType: "jodoh", expected: sumatifCounts.jodoh, defaultPoints: 20, label: "Sumatif Menjodohkan" },
        { key: "sumatifUraianQuestions", forcedType: "uraian", expected: sumatifCounts.uraian, defaultPoints: 25, label: "Sumatif Uraian" }
      ];
      const buckets = {};
      for (const spec of bucketSpecs) {
        buckets[spec.key] = sanitizeBucketItems(rawParsed[spec.key], spec.forcedType, spec.defaultPoints).slice(
          0,
          spec.expected
        );
      }
      for (let round = 0; round < 2; round++) {
        const deficits = bucketSpecs.filter((s) => buckets[s.key].length < s.expected);
        if (deficits.length === 0) break;
        const existingPrompts = deficits.flatMap((d) => buckets[d.key].map((item) => item.prompt || "")).filter(Boolean).slice(0, 12);
        const topUpSchemaProps = {};
        const topUpRequired = [];
        const topUpLines = [];
        for (const d of deficits) {
          const need = d.expected - buckets[d.key].length;
          topUpSchemaProps[d.key] = { type: Type.ARRAY, items: questionItemSchema };
          topUpRequired.push(d.key);
          topUpLines.push(`- ${d.key} (${d.label}): buat TEPAT ${need} soal tambahan bertipe "${d.forcedType}".`);
        }
        const topUpPrompt = `Lengkapi kekurangan jumlah soal untuk Mata Pelajaran ${subjectName || "SMK"} (${kelasTarget}), Topik "${topic || "-"}", TP: "${learningObjectives}".
Buat soal BARU (jangan mengulang soal sebelumnya${existingPrompts.length > 0 ? `: ${existingPrompts.join(" | ")}` : ""}).
Hasilkan jumlah TEPAT sesuai daftar berikut:
${topUpLines.join("\n")}`;
        const topUpRes = await generateWithRetryAndFallback(ai, topUpPrompt, {
          type: Type.OBJECT,
          properties: topUpSchemaProps,
          required: topUpRequired
        });
        const topUpText = (topUpRes.response.text || "").trim();
        if (topUpText) {
          const parsedTopUp = JSON.parse(topUpText);
          for (const d of deficits) {
            const extra = sanitizeBucketItems(parsedTopUp[d.key], d.forcedType, d.defaultPoints);
            buckets[d.key] = [...buckets[d.key], ...extra].slice(0, d.expected);
          }
        }
      }
      const combinedSumatif = rebalanceSumatifPoints([
        ...buckets.sumatifPgQuestions,
        ...buckets.sumatifPgkQuestions,
        ...buckets.sumatifBsmQuestions,
        ...buckets.sumatifJodohQuestions,
        ...buckets.sumatifUraianQuestions
      ]);
      const rawFormative = rawParsed.formative || {};
      const generated = {
        initialQuestions: buckets.initialPgQuestions,
        readinessRule: rawParsed.readinessRule,
        formative: {
          caseTitle: includeFormative ? String(rawFormative.caseTitle || "") : "",
          caseScenario: includeFormative ? String(rawFormative.caseScenario || "") : "",
          casePrompt: includeFormative ? String(rawFormative.casePrompt || "") : "",
          checklistItems: includeFormative && Array.isArray(rawFormative.checklistItems) ? rawFormative.checklistItems.map(String) : [],
          reflectionQuestions: includeFormative && Array.isArray(rawFormative.reflectionQuestions) ? rawFormative.reflectionQuestions.map(String) : [],
          questions: []
        },
        sumatifQuestions: combinedSumatif
      };
      res.json({ generated, modelUsed });
    } catch (err) {
      const parsed = parseGeminiError(err);
      console.error("Error /api/generate-assessment:", err);
      if (parsed.statusCode === 503) {
        res.status(503).json({
          error: "Layanan AI sedang mengalami lonjakan permintaan sementara (503). Sistem telah mencoba ulang otomatis \u2014 silakan tunggu beberapa detik lalu klik Generate ulang.",
          code: 503,
          status: "UNAVAILABLE",
          retryable: true
        });
        return;
      }
      if (parsed.statusCode === 429) {
        res.status(429).json({
          error: "Batas permintaan layanan AI tercapai sementara (429). Mohon tunggu sejenak lalu coba lagi.",
          code: 429,
          status: "RESOURCE_EXHAUSTED",
          retryable: true
        });
        return;
      }
      res.status(parsed.statusCode >= 400 && parsed.statusCode < 600 ? parsed.statusCode : 500).json({
        error: parsed.message,
        code: parsed.statusCode,
        retryable: parsed.retryable
      });
    }
  });
  return app2;
}
async function startServer() {
  const app2 = createApiApp();
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app2.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(__dirname2, "dist");
    app2.use(express.static(distDir));
    app2.get("*", (_req, res) => {
      res.sendFile(path2.join(distDir, "index.html"));
    });
  }
  app2.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}
if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}

// api/index.ts
var app = createApiApp();
var index_default = app;
export {
  index_default as default
};
