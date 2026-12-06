import type {
  AppDatabase,
  AssessmentPackage,
  InitialQuestion,
  MatchingPair,
  QuestionType,
  ReadinessLevel,
  StudentAttempt,
  SumatifAnswerValue,
  SumatifQuestion,
} from '../types.ts';

export const DEFAULT_SCHOOL_LOGO = '/assets/aistudio/logo_d004d6e9.png';
export const DEFAULT_CAMPUS_HERO = '/assets/aistudio/hal_smkn_1_sidayu_b04780dc.PNG';

export const DEFAULT_SCHOOL_CLASSES = [
  'X TKJ 1',
  'X TKJ 2',
  'X APHPI 1',
  'X NKPI 1',
  'X TKR 1',
  'XI TKJ 1',
  'XI TKJ 2',
  'XI APHPI 1',
  'XI NKPI 1',
  'XI TKR 1',
  'XII TKJ 1',
  'XII TKJ 2',
  'XII APHPI 1',
  'XII NKPI 1',
  'XII TKR 1',
];

export const CLASS_LIST_SUGGESTIONS = [
  ...DEFAULT_SCHOOL_CLASSES,
  'Semua Kelas X',
  'Semua Kelas XI',
  'Semua Kelas XII',
  'Semua Kelas',
];

export interface StandardSubjectPreset {
  code: string;
  name: string;
  kelompok: string;
  description: string;
}

export const STANDARD_SMK_SUBJECTS: StandardSubjectPreset[] = [
  {
    code: 'PABP',
    name: 'Pendidikan Agama dan Budi Pekerti',
    kelompok: 'Umum',
    description: 'Penguatan keimanan, ketakwaan, akhlak mulia, dan toleransi dalam kehidupan bermasyarakat dan dunia kerja.',
  },
  {
    code: 'PP',
    name: 'Pendidikan Pancasila',
    kelompok: 'Umum',
    description: 'Penerapan nilai-nilai Pancasila, konstitusi, bhineka tunggal ika, dan kesadaran berbangsa.',
  },
  {
    code: 'BIND',
    name: 'Bahasa Indonesia',
    kelompok: 'Umum',
    description: 'Literasi membaca, menyimak, menulis teks eksposisi, negosiasi, laporan hasil observasi, dan komunikasi profesional.',
  },
  {
    code: 'PJOK',
    name: 'Pendidikan Jasmani, Olahraga, dan Kesehatan',
    kelompok: 'Umum',
    description: 'Kebugaran jasmani, keterampilan gerak olahraga, serta kesadaran kesehatan dan keselamatan kerja.',
  },
  {
    code: 'SEJ',
    name: 'Sejarah',
    kelompok: 'Umum',
    description: 'Pemahaman kronologis sejarah Indonesia dan berpikir historis untuk membangun wawasan kebangsaan.',
  },
  {
    code: 'SBD',
    name: 'Seni Budaya',
    kelompok: 'Umum',
    description: 'Apresiasi dan kreasi karya seni rupa, musik, tari, atau teater berbasis kearifan lokal.',
  },
  {
    code: 'BJAWA',
    name: 'Bahasa Jawa',
    kelompok: 'Muatan Lokal',
    description: 'Penguasaan unggah-ungguh basa, aksara Jawa, dan pelestarian sastra budaya Jawa Timur.',
  },
  {
    code: 'MAT',
    name: 'Matematika',
    kelompok: 'Umum',
    description: 'Barisan dan deret, aljabar, geometri, statistika, serta pemodelan matematika kontekstual SMK.',
  },
  {
    code: 'BING',
    name: 'Bahasa Inggris',
    kelompok: 'Umum',
    description: 'Komunikasi lisan dan tulisan bahasa Inggris untuk konteks umum dan kejuruan (ESP).',
  },
  {
    code: 'INF',
    name: 'Informatika',
    kelompok: 'Kejuruan & Umum',
    description: 'Berpikir komputasional, algoritma, sistem komputer, jaringan, dan analisis data.',
  },
  {
    code: 'IPAS',
    name: 'Projek Ilmu Pengetahuan Alam dan Sosial',
    kelompok: 'Kejuruan',
    description: 'Integrasi fenomena alam dan sosial melalui projek ilmiah terapan sesuai konteks keahlian SMK.',
  },
  {
    code: 'DDPK',
    name: 'Dasar-dasar Program Keahlian',
    kelompok: 'Kejuruan',
    description: 'Pengenalan profesi, K3LH, proses bisnis, dan kompetensi dasar teknis program keahlian.',
  },
  {
    code: 'KK',
    name: 'Mata Pelajaran Konsentrasi Keahlian',
    kelompok: 'Kejuruan',
    description: 'Kompetensi inti keahlian spesifik sesuai jurusan (TKJ, APHPI, NKPI, TKR, dan lainnya).',
  },
  {
    code: 'KIK',
    name: 'Kreativitas, Inovasi, dan Kewirausahaan',
    kelompok: 'Kejuruan',
    description: 'Perancangan produk/jasa inovatif, model bisnis, pemasaran, dan pengelolaan unit usaha.',
  },
  {
    code: 'MPP',
    name: 'Mata Pelajaran Pilihan',
    kelompok: 'Pilihan',
    description: 'Pendalaman kompetensi lintas minat atau penguatan keahlian tambahan sesuai kebutuhan industri.',
  },
  {
    code: 'BK',
    name: 'Bimbingan Konseling',
    kelompok: 'Layanan Konseling',
    description: 'Pengembangan pribadi, sosial, belajar, dan perencanaan karier murid SMK setelah lulus.',
  },
  {
    code: 'KKA',
    name: 'Koding dan Kecerdasan Artifisial',
    kelompok: 'Pilihan & Kejuruan',
    description: 'Pemrograman terstruktur, logika komputasi, literasi data, dan pemanfaatan kecerdasan artifisial secara etis.',
  },
];

export const INITIAL_DATABASE: AppDatabase = {
  version: 3,
  classes: [...DEFAULT_SCHOOL_CLASSES],
  school: {
    schoolName: 'SMKN 1 Sidayu Gresik',
    address: 'Jl. Raya Wadeng, Kec. Sidayu, Kab. Gresik, Jawa Timur 61153',
    academicYear: '2025/2026',
    semester: 'Genap',
    principalName: 'Drs. H. Sucipto, M.Pd.',
    principalNip: '19680412 199403 1 008',
    customLogoDataUrl: null,
  },
  subjects: STANDARD_SMK_SUBJECTS.map((p) => ({
    id: `sub-${p.code.toLowerCase()}`,
    code: p.code,
    name: p.name,
    kelompok: p.kelompok,
    description: p.description,
  })),
  users: [
    {
      id: 'usr-admin',
      name: 'Operator Akademik SMKN 1 Sidayu',
      username: 'admin',
      password: 'admin123',
      role: 'admin',
      identityNumber: 'ADM-001',
      createdAt: '2026-01-10T07:00:00.000Z',
    },
    {
      id: 'usr-guru-1',
      name: 'Nurul Hidayah, S.Kom.',
      username: 'guru.ika',
      password: 'guru123',
      role: 'guru',
      identityNumber: '19910514 201903 2 012',
      subjectIds: ['sub-inf', 'sub-kka'],
      createdAt: '2026-01-10T07:15:00.000Z',
    },
    {
      id: 'usr-guru-2',
      name: 'Ahmad Fauzi, S.Pd.',
      username: 'guru.mat',
      password: 'guru123',
      role: 'guru',
      identityNumber: '19881103 201502 1 004',
      subjectIds: ['sub-mat'],
      createdAt: '2026-01-10T07:20:00.000Z',
    },
    {
      id: 'usr-murid-1',
      name: 'Rizky Pratama',
      username: 'murid.rizky',
      password: 'murid123',
      role: 'murid',
      identityNumber: '0084512901',
      kelas: 'X TKJ 1',
      createdAt: '2026-01-11T08:00:00.000Z',
    },
    {
      id: 'usr-murid-2',
      name: 'Siti Aisyah',
      username: 'murid.siti',
      password: 'murid123',
      role: 'murid',
      identityNumber: '0084512902',
      kelas: 'X TKJ 1',
      createdAt: '2026-01-11T08:05:00.000Z',
    },
    {
      id: 'usr-murid-3',
      name: 'Bagas Saputra',
      username: 'murid.bagas',
      password: 'murid123',
      role: 'murid',
      identityNumber: '0084512903',
      kelas: 'X APHPI 1',
      createdAt: '2026-01-11T08:10:00.000Z',
    },
  ],
  packages: [
    {
      id: 'pkg-inf-01',
      subjectId: 'sub-inf',
      teacherId: 'usr-guru-1',
      kelasTarget: 'X TKJ 1',
      topic: 'Logika Algoritma & Berpikir Komputasional',
      learningObjectives:
        'Murid mampu memecah masalah kompleks (dekomposisi), mengenali pola, menyusun pseudocode/flowchart terstruktur, serta mengevaluasi efisiensi solusi algoritmik pada kasus nyata jaringan dan sistem digital.',
      durationMinutes: 30,
      token: 'KKA2026',
      status: 'aktif',
      createdAt: '2026-02-01T08:00:00.000Z',
      updatedAt: '2026-02-01T08:00:00.000Z',
      initialQuestions: [
        {
          id: 'iq-1',
          prompt: 'Ketika menghadapi permasalahan jaringan lab komputer yang lambat, langkah pertama berpikir komputasional yang paling tepat untuk memecah masalah menjadi bagian kecil (kabel, switch, router, perangkat) disebut...',
          options: [
            { id: 'iq1-a', text: 'Belum memahami konsep langkah pemecahan masalah komputasional', score: 1 },
            { id: 'iq1-b', text: 'Abstraksi — menyembunyikan detail teknis yang rumit', score: 2 },
            { id: 'iq1-c', text: 'Dekomposisi — memecah masalah besar menjadi sub-masalah terkelola', score: 3 },
          ],
        },
        {
          id: 'iq-2',
          prompt: 'Seberapa terbiasa Anda membaca dan menyusun diagram alir (flowchart) menggunakan simbol kondisi percabangan (diamond/belah ketupat)?',
          options: [
            { id: 'iq2-a', text: 'Baru mengenal simbol dasar mulai dan selesai saja', score: 1 },
            { id: 'iq2-b', text: 'Pernah membuat diagram alir sederhana tanpa percabangan majemuk', score: 2 },
            { id: 'iq2-c', text: 'Mampu menyusun diagram alir dengan percabangan IF-ELSE dan perulangan', score: 3 },
          ],
        },
        {
          id: 'iq-3',
          prompt: 'Jika sebuah algoritma memiliki langkah perulangan "Ulangi selama status koneksi belum terhubung", struktur kontrol yang digunakan adalah...',
          options: [
            { id: 'iq3-a', text: 'Saya belum dapat membedakan struktur urutan dan perulangan', score: 1 },
            { id: 'iq3-b', text: 'Struktur percabangan satu arah', score: 2 },
            { id: 'iq3-c', text: 'Struktur perulangan bersyarat (Looping / While)', score: 3 },
          ],
        },
        {
          id: 'iq-4',
          prompt: 'Bagaimana pengalaman Anda dalam mengevaluasi kesalahan logika (debugging) pada sebuah urutan instruksi atau kode program?',
          options: [
            { id: 'iq4-a', text: 'Masih kesulitan menemukan baris instruksi yang keliru', score: 1 },
            { id: 'iq4-b', text: 'Bisa menemukan kesalahan sintaks, tetapi perlu panduan untuk kesalahan logika', score: 2 },
            { id: 'iq4-c', text: 'Mampu melakukan penelusuran alur (tracing) langkah demi langkah secara mandiri', score: 3 },
          ],
        },
      ],
      readinessRule: {
        dasarMaxPercent: 50,
        menengahMaxPercent: 80,
        dasarFeedback:
          'Kesiapan Awal Tingkat Dasar: Disarankan mempelajari kembali 4 pilar berpikir komputasional dan simbol dasar flowchart (Terminator, Proses, Keputusan) sebelum melangkah ke studi kasus.',
        menengahFeedback:
          'Kesiapan Awal Tingkat Menengah: Anda sudah memahami dasar dekomposisi dan alur logika. Fokuskan pendalaman pada perancangan percabangan bersyarat dan efisiensi algoritma.',
        lanjutFeedback:
          'Kesiapan Awal Tingkat Lanjut: Pemahaman awal Anda sangat baik! Anda siap merancang solusi algoritmik terstruktur untuk studi kasus kompleks dan membimbing rekan sejawat.',
      },
      formative: {
        caseTitle: 'Optimasi Antrean Praktikum & Peminjaman Perangkat Lab TKJ',
        caseScenario:
          'Laboratorium TKJ SMKN 1 Sidayu memiliki 36 unit komputer dan 10 set crimping tool untuk melayani 36 murid dalam satu sesi praktikum. Sering terjadi penumpukan murid di meja alat karena pencatatan peminjaman masih manual dan pengecekan kelayakan kabel LAN dilakukan satu per satu di akhir jam pelajaran, sehingga 15 menit terakhir selalu terbuang. Guru meminta Anda merancang alur logika sistem peminjaman dan pengecekan otomatis berbasis QR/ID Murid.',
        casePrompt:
          'Uraikan rancangan penyelesaian Anda menggunakan minimal 3 pilar berpikir komputasional (Dekomposisi, Pengenalan Pola, Abstraksi, dan Algoritma). Jelaskan juga kondisi percabangan (IF-ELSE) yang diperlukan jika alat dikembalikan dalam kondisi rusak atau terlambat.',
        checklistItems: [
          { id: 'chk-1', text: 'Saya mampu memecah masalah antrean lab menjadi komponen input, proses, dan output secara terstruktur.' },
          { id: 'chk-2', text: 'Saya dapat membedakan data penting (ID murid, ID alat, status kelayakan) dari detail yang tidak relevan (abstraksi).' },
          { id: 'chk-3', text: 'Saya menyertakan logika percabangan (IF-ELSE) untuk menangani pengecualian kondisi alat.' },
          { id: 'chk-4', text: 'Saya telah memeriksa ulang alur algoritma agar tidak terjadi jalan buntu (infinite loop atau deadlock).' },
        ],
        reflectionQuestions: [
          {
            id: 'ref-1',
            question: 'Bagian mana dari pemecahan studi kasus di atas yang paling menantang bagi Anda, dan strategi apa yang Anda gunakan untuk mengatasinya?',
          },
          {
            id: 'ref-2',
            question: 'Bagaimana konsep berpikir komputasional yang Anda pelajari hari ini dapat diterapkan pada pekerjaan teknisi jaringan atau kehidupan sehari-hari di Sidayu?',
          },
          {
            id: 'ref-3',
            question: 'Target perbaikan belajar apa yang ingin Anda capai sebelum mengerjakan Asesmen Sumatif?',
          },
        ],
      },
      sumatifQuestions: [
        {
          id: 'sq-1',
          type: 'pg',
          prompt:
            'Dalam penyusunan algoritma sistem peminjaman alat lab, proses menyaring informasi agar hanya mencatat NISN, kode alat, dan jam pinjam sambil mengabaikan warna baju murid termasuk penerapan pilar...',
          points: 20,
          options: [
            { id: 'sq1-a', text: 'Dekomposisi' },
            { id: 'sq1-b', text: 'Abstraksi' },
            { id: 'sq1-c', text: 'Pengenalan Pola' },
            { id: 'sq1-d', text: 'Iterasi Rekursif' },
          ],
          correctOptionId: 'sq1-b',
        },
        {
          id: 'sq-2',
          type: 'pgk',
          prompt:
            'Pilih SEMUA pernyataan yang merupakan ciri-ciri algoritma yang baik dan tepat untuk diimplementasikan dalam sistem komputer! (Jawaban benar lebih dari satu)',
          points: 20,
          options: [
            { id: 'sq2-a', text: 'Memiliki titik berhenti (finiteness) setelah sejumlah langkah terbatas' },
            { id: 'sq2-b', text: 'Setiap langkah didefinisikan secara jelas dan tidak ambigu (definiteness)' },
            { id: 'sq2-c', text: 'Boleh menghasilkan keluaran acak meskipun masukannya identik setiap saat' },
            { id: 'sq2-d', text: 'Efektif sehingga setiap instruksi dasar dapat dijalankan secara logis' },
          ],
          correctOptionIds: ['sq2-a', 'sq2-b', 'sq2-d'],
        },
        {
          id: 'sq-3',
          type: 'bsm',
          prompt:
            'Tentukan apakah setiap pernyataan mengenai struktur kontrol dan pseudocode berikut bernilai BENAR atau SALAH:',
          points: 20,
          statements: [
            {
              id: 'sq3-s1',
              text: 'Simbol belah ketupat (diamond) pada flowchart digunakan untuk menyatakan pengambilan keputusan/percabangan kondisi.',
              isTrue: true,
            },
            {
              id: 'sq3-s2',
              text: 'Perulangan FOR lebih tepat digunakan ketika jumlah iterasi sudah diketahui pasti sebelumnya (misalnya mengecek tepat 36 komputer).',
              isTrue: true,
            },
            {
              id: 'sq3-s3',
              text: 'Pseudocode hanya dapat dijalankan langsung oleh prosesor tanpa perlu diterjemahkan ke bahasa pemrograman.',
              isTrue: false,
            },
          ],
        },
        {
          id: 'sq-4',
          type: 'jodoh',
          prompt:
            'Jodohkan setiap pilar atau komponen berpikir komputasional di kolom kiri dengan deskripsi penerapannya yang tepat di kolom kanan:',
          points: 20,
          matchingPairs: [
            {
              id: 'sq4-p1',
              leftText: 'Dekomposisi',
              rightText: 'Memecah masalah jaringan lambat menjadi pemeriksaan kabel, switch, dan router',
            },
            {
              id: 'sq4-p2',
              leftText: 'Pengenalan Pola',
              rightText: 'Menemukan bahwa kemacetan alat selalu terjadi setiap 15 menit terakhir praktikum',
            },
            {
              id: 'sq4-p3',
              leftText: 'Percabangan IF-ELSE',
              rightText: 'Menentukan aksi berbeda ketika alat kembali dalam kondisi baik vs rusak',
            },
          ],
        },
        {
          id: 'sq-5',
          type: 'uraian',
          prompt:
            'Tuliskan pseudocode atau langkah algoritmik singkat untuk memeriksa suhu ruang server Lab TKJ: jika suhu > 28°C maka nyalakan kipas pendingin dan kirim peringatan ke teknisi, jika suhu antara 20°C–28°C tampilkan "Status Normal", selain itu matikan kipas pendingin.',
          points: 20,
          keywords: ['if', 'suhu', '28', 'else', 'kipas', 'normal'],
          rubricHint:
            'Skor penuh bila memuat struktur kondisional lengkap (IF suhu > 28, ELSE IF suhu >= 20, ELSE) serta aksi keluaran yang sesuai untuk ketiga kondisi.',
        },
      ],
    },
    {
      id: 'pkg-mat-01',
      subjectId: 'sub-mat',
      teacherId: 'usr-guru-2',
      kelasTarget: 'Semua Kelas X',
      topic: 'Barisan dan Deret dalam Konteks Produksi & Perhitungan Teknis',
      learningObjectives:
        'Murid mampu memodelkan pola pertumbuhan atau penurunan tetap menggunakan barisan/deret aritmetika dan geometri untuk memprediksi kapasitas produksi serta estimasi biaya di dunia kerja SMK.',
      durationMinutes: 35,
      token: 'MAT2026',
      status: 'aktif',
      createdAt: '2026-02-03T09:00:00.000Z',
      updatedAt: '2026-02-03T09:00:00.000Z',
      initialQuestions: [
        {
          id: 'mq-1',
          prompt: 'Diketahui urutan bilangan: 12, 17, 22, 27, ... Berapakah selisih tetap (beda) antar suku berurutan tersebut?',
          options: [
            { id: 'mq1-a', text: 'Belum yakin cara menghitung selisih pola bilangan', score: 1 },
            { id: 'mq1-b', text: '4', score: 2 },
            { id: 'mq1-c', text: '5 (Barisan Aritmetika naik)', score: 3 },
          ],
        },
        {
          id: 'mq-2',
          prompt: 'Dalam dunia industri, penambahan produksi sebesar 10% setiap bulan merupakan contoh penerapan konsep...',
          options: [
            { id: 'mq2-a', text: 'Belum pernah membedakan aritmetika dan geometri', score: 1 },
            { id: 'mq2-b', text: 'Barisan Aritmetika dengan beda tetap', score: 2 },
            { id: 'mq2-c', text: 'Barisan Geometri dengan rasio r = 1,1', score: 3 },
          ],
        },
        {
          id: 'mq-3',
          prompt: 'Seberapa siap Anda menggunakan rumus suku ke-n (Un) dan jumlah n suku pertama (Sn) untuk menyelesaikan soal cerita kontekstual?',
          options: [
            { id: 'mq3-a', text: 'Masih memerlukan contoh langkah demi langkah dari awal', score: 1 },
            { id: 'mq3-b', text: 'Ingat rumusnya, namun terkadang keliru menentukan a, b, atau r dari soal cerita', score: 2 },
            { id: 'mq3-c', text: 'Siap memodelkan soal cerita menjadi rumus Un dan Sn secara mandiri', score: 3 },
          ],
        },
      ],
      readinessRule: {
        dasarMaxPercent: 50,
        menengahMaxPercent: 80,
        dasarFeedback:
          'Kesiapan Awal Tingkat Dasar: Tinjau kembali perbedaan pola penjumlahan tetap (beda b) dan perkalian tetap (rasio r) sebelum masuk ke pemodelan kasus.',
        menengahFeedback:
          'Kesiapan Awal Tingkat Menengah: Anda sudah mengenali pola dasar. Latih ketelitian dalam memetakan kalimat soal menjadi variabel a, b, r, dan n.',
        lanjutFeedback:
          'Kesiapan Awal Tingkat Lanjut: Penguasaan konsep barisan dan deret Anda sangat solid. Fokuskan pada validasi perhitungan efisiensi biaya pada studi kasus.',
      },
      formative: {
        caseTitle: 'Perencanaan Target Produksi Unit Usaha Sekolah (TEFA) SMKN 1 Sidayu',
        caseScenario:
          'Unit Teaching Factory (TEFA) jurusan APHPI dan TKJ berkolaborasi memasarkan paket produk olahan bandeng kemasan vakum dan layanan perakitan jaringan UMKM di Kecamatan Sidayu. Pada minggu ke-1, tim mampu memproduksi 40 paket. Karena peningkatan keterampilan kerja, target produksi dinaikkan secara tetap sebanyak 12 paket setiap minggu selama 8 minggu berturut-turut.',
        casePrompt:
          'Tentukan: (1) Banyaknya produksi pada minggu ke-8, dan (2) Total akumulasi paket yang diproduksi selama 8 minggu penuh. Jelaskan langkah pemodelan aritmetika yang Anda gunakan agar mudah dipahami oleh bagian keuangan TEFA.',
        checklistItems: [
          { id: 'mchk-1', text: 'Saya mampu mengidentifikasi suku pertama (a = 40) dan beda (b = 12) dari teks kasus.' },
          { id: 'mchk-2', text: 'Saya membedakan dengan tepat kapan harus menghitung Un (produksi minggu ke-8) dan Sn (total 8 minggu).' },
          { id: 'mchk-3', text: 'Saya memeriksa kembali hasil perhitungan aritmetika agar bebas dari kesalahan hitung.' },
        ],
        reflectionQuestions: [
          {
            id: 'mref-1',
            question: 'Mengapa kemampuan membedakan suku ke-n (Un) dan jumlah n suku (Sn) sangat penting dalam perencanaan usaha nyata?',
          },
          {
            id: 'mref-2',
            question: 'Bagian perhitungan mana yang paling perlu Anda perhatikan ketelitiannya saat ujian sumatif nanti?',
          },
        ],
      },
      sumatifQuestions: [
        {
          id: 'msq-1',
          type: 'pg',
          prompt:
            'Sebuah bengkel praktik menyiapkan rak penyimpanan kabel bertingkat. Rak paling atas memuat 15 gulung kabel, rak di bawahnya selalu bertambah 4 gulung dari rak di atasnya. Banyak gulung kabel pada rak ke-6 dari atas adalah...',
          points: 20,
          options: [
            { id: 'msq1-a', text: '31 gulung' },
            { id: 'msq1-b', text: '35 gulung' },
            { id: 'msq1-c', text: '39 gulung' },
            { id: 'msq1-d', text: '43 gulung' },
          ],
          correctOptionId: 'msq1-b',
        },
        {
          id: 'msq-2',
          type: 'pgk',
          prompt:
            'Diketahui suatu barisan geometri memiliki suku pertama a = 3 dan rasio r = 2. Pilih SEMUA pernyataan yang benar mengenai barisan tersebut:',
          points: 20,
          options: [
            { id: 'msq2-a', text: 'Suku ke-4 barisan tersebut bernilai 24' },
            { id: 'msq2-b', text: 'Selisih antar suku selalu tetap sebesar 3' },
            { id: 'msq2-c', text: 'Jumlah 4 suku pertama (S4) adalah 45' },
            { id: 'msq2-d', text: 'Setiap suku diperoleh dengan mengalikan suku sebelumnya dengan 2' },
          ],
          correctOptionIds: ['msq2-a', 'msq2-c', 'msq2-d'],
        },
        {
          id: 'msq-3',
          type: 'bsm',
          prompt:
            'Evaluasilah kebenaran pernyataan tentang barisan dan deret berikut ini:',
          points: 20,
          statements: [
            {
              id: 'msq3-s1',
              text: 'Pada barisan aritmetika dengan beda negatif (b < 0), nilai suku-sukunya semakin mengecil seiring bertambahnya n.',
              isTrue: true,
            },
            {
              id: 'msq3-s2',
              text: 'Deret aritmetika adalah perkalian berurutan seluruh suku pada barisan aritmetika.',
              isTrue: false,
            },
            {
              id: 'msq3-s3',
              text: 'Jika rasio barisan geometri memenuhi 0 < r < 1, maka deret geometri tak hingganya bersifat konvergen.',
              isTrue: true,
            },
          ],
        },
        {
          id: 'msq-4',
          type: 'jodoh',
          prompt:
            'Jodohkan rumus/istilah barisan dan deret berikut dengan fungsi perhitungannya yang tepat:',
          points: 20,
          matchingPairs: [
            {
              id: 'msq4-p1',
              leftText: 'Un = a + (n - 1)b',
              rightText: 'Menentukan suku ke-n pada barisan aritmetika',
            },
            {
              id: 'msq4-p2',
              leftText: 'Sn = n/2 × (2a + (n - 1)b)',
              rightText: 'Menghitung total akumulasi n suku pertama deret aritmetika',
            },
            {
              id: 'msq4-p3',
              leftText: 'Un = a × r^(n - 1)',
              rightText: 'Menentukan suku ke-n pada barisan geometri',
            },
          ],
        },
        {
          id: 'msq-5',
          type: 'uraian',
          prompt:
            'Sebuah unit pengolahan ikan di Sidayu memproduksi 200 kg olahan pada bulan pertama, dan meningkat tetap 25 kg setiap bulan. Hitunglah total produksi selama 6 bulan pertama (S6) beserta langkah perhitungannya!',
          points: 20,
          keywords: ['200', '25', '1575', 's6'],
          rubricHint: 'a = 200, b = 25, n = 6 -> S6 = (6/2) * (2*200 + 5*25) = 3 * 525 = 1575 kg.',
        },
      ],
    },
  ],
  attempts: [
    {
      id: 'att-seed-siti',
      packageId: 'pkg-inf-01',
      studentId: 'usr-murid-2',
      updatedAt: '2026-02-05T10:15:00.000Z',
      stage1: {
        completedAt: '2026-02-05T08:12:00.000Z',
        answers: {
          'iq-1': 'iq1-c',
          'iq-2': 'iq2-c',
          'iq-3': 'iq3-c',
          'iq-4': 'iq4-b',
        },
        score: 11,
        maxScore: 12,
        percent: 92,
        level: 'Lanjut',
      },
      stage2: {
        completedAt: '2026-02-05T08:40:00.000Z',
        caseAnalysis:
          'Dekomposisi: membagi sistem menjadi modul Peminjaman QR, Modul Pengecekan Kabel, dan Modul Pengembalian. Abstraksi: cukup menyimpan NISN, Kode Alat, Jam Pinjam, dan Status Pin. Percabangan IF-ELSE: IF status_kabel == "Rusak" THEN catat ke daftar perawatan dan blokir peminjaman ulang alat tersebut sampai diperbaiki teknisi.',
        checkedItemIds: ['chk-1', 'chk-2', 'chk-3', 'chk-4'],
        reflectionAnswers: {
          'ref-1': 'Merancang kondisi pengecualian ketika alat dikembalikan terlambat namun masih dipakai kelompok lain.',
          'ref-2': 'Sangat membantu ketika melakukan troubleshooting koneksi LAN di bengkel TKJ agar lebih sistematis.',
          'ref-3': 'Lebih teliti membaca operator logika AND/OR pada pseudocode.',
        },
        teacherComment: 'Analisis dekomposisi dan penanganan kondisi pengecualian sudah sangat runtut dan aplikatif. Pertahankan ketelitian!',
      },
      stage3: {
        startedAt: '2026-02-05T09:30:00.000Z',
        completedAt: '2026-02-05T09:51:00.000Z',
        answers: {
          'sq-1': 'sq1-b',
          'sq-2': ['sq2-a', 'sq2-b', 'sq2-d'],
          'sq-3': { 'sq3-s1': true, 'sq3-s2': true, 'sq3-s3': false },
          'sq-4': { 'sq4-p1': 'sq4-p1', 'sq4-p2': 'sq4-p2', 'sq4-p3': 'sq4-p3' },
          'sq-5':
            'INPUT suhu\nIF suhu > 28 THEN\n  NYALAKAN kipas_pendingin\n  KIRIM peringatan_ke_teknisi\nELSE IF suhu >= 20 AND suhu <= 28 THEN\n  TAMPILKAN "Status Normal"\nELSE\n  MATIKAN kipas_pendingin\nEND IF',
        },
        autoScore: 100,
        finalScore: 100,
        maxScore: 100,
        tabViolations: 0,
        violationLogs: [],
        uraianScores: { 'sq-5': 20 },
      },
    },
  ],
};

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateToken(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export function determineReadinessLevel(percent: number, pkg: AssessmentPackage): ReadinessLevel {
  if (percent <= pkg.readinessRule.dasarMaxPercent) return 'Dasar';
  if (percent <= pkg.readinessRule.menengahMaxPercent) return 'Menengah';
  return 'Lanjut';
}

export function getReadinessFeedback(level: ReadinessLevel, pkg: AssessmentPackage): string {
  if (level === 'Dasar') return pkg.readinessRule.dasarFeedback;
  if (level === 'Menengah') return pkg.readinessRule.menengahFeedback;
  return pkg.readinessRule.lanjutFeedback;
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  pg: 'Pilihan Ganda (PG)',
  pgk: 'Pilihan Ganda Kompleks',
  bsm: 'Benar / Salah Majemuk',
  jodoh: 'Menjodohkan',
  uraian: 'Uraian Singkat / Esai',
};

export function getShuffledMatchingChoices(
  questionId: string,
  pairs: MatchingPair[]
): Array<{ id: string; text: string }> {
  const list = pairs.map((p) => ({ id: p.id, text: p.rightText }));
  if (list.length <= 1) return list;

  // Deterministic pseudo-random shuffle seeded by questionId
  let seed = 0;
  for (let i = 0; i < questionId.length; i++) {
    seed = (seed * 31 + questionId.charCodeAt(i)) >>> 0;
  }
  for (let i = list.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  // Ensure order isn't identical to original when >= 2 items
  if (list.every((item, idx) => item.id === pairs[idx].id)) {
    const first = list.shift();
    if (first) list.push(first);
  }
  return list;
}

export function isAnswerValueFilled(val: SumatifAnswerValue | undefined, expectedItemsCount?: number): boolean {
  if (val === undefined || val === null) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') {
    const entries = Object.entries(val).filter(([, v]) => {
      if (typeof v === 'boolean') return true;
      if (typeof v === 'string') return v.trim().length > 0;
      return false;
    });
    if (expectedItemsCount && expectedItemsCount > 0) {
      return entries.length >= expectedItemsCount;
    }
    return entries.length > 0;
  }
  return false;
}

export function getInitialQuestionType(q: InitialQuestion): QuestionType {
  if (
    q.type === 'pgk' ||
    q.type === 'bsm' ||
    q.type === 'jodoh' ||
    q.type === 'uraian' ||
    q.type === 'pg'
  ) {
    return q.type;
  }
  return 'pg';
}

export function getInitialQuestionMaxScore(q: InitialQuestion): number {
  const qType = getInitialQuestionType(q);
  if (qType === 'pg' && !q.correctOptionId) {
    const opts = q.options || [];
    if (opts.some((o) => typeof o.score === 'number')) {
      return Math.max(...opts.map((o) => o.score ?? 1), 0);
    }
  }
  return Math.max(1, q.points || 10);
}

export function scoreSumatifQuestion(
  q: SumatifQuestion,
  answer: SumatifAnswerValue | undefined
): number {
  if (answer === undefined || answer === null) return 0;

  if (q.type === 'pg') {
    return answer === q.correctOptionId ? q.points : 0;
  }

  if (q.type === 'pgk') {
    const selected = Array.isArray(answer) ? answer : [];
    const correct = q.correctOptionIds || [];
    if (correct.length === 0) return 0;
    const allOptionsCount = q.options?.length || 1;
    // Partial balanced scoring: reward correct picks, penalize wrong picks, clamp 0..points
    let hits = 0;
    let falsePicks = 0;
    for (const id of selected) {
      if (correct.includes(id)) hits++;
      else falsePicks++;
    }
    if (hits === correct.length && falsePicks === 0) return q.points;
    const raw = ((hits / correct.length) - falsePicks / Math.max(1, allOptionsCount - correct.length)) * q.points;
    return Math.max(0, Math.round(raw));
  }

  if (q.type === 'bsm') {
    const statements = q.statements || [];
    if (statements.length === 0 || typeof answer !== 'object' || Array.isArray(answer)) return 0;
    const ansMap = answer as Record<string, boolean>;
    let correctCount = 0;
    for (const st of statements) {
      if (ansMap[st.id] === st.isTrue) correctCount++;
    }
    return Math.round((correctCount / statements.length) * q.points);
  }

  if (q.type === 'jodoh') {
    const pairs = q.matchingPairs || [];
    if (pairs.length === 0 || typeof answer !== 'object' || Array.isArray(answer)) return 0;
    const ansMap = answer as Record<string, string>;
    let correctCount = 0;
    for (const p of pairs) {
      if (ansMap[p.id] === p.id) correctCount++;
    }
    return Math.round((correctCount / pairs.length) * q.points);
  }

  if (q.type === 'uraian') {
    const text = typeof answer === 'string' ? answer.trim().toLowerCase() : '';
    if (!text) return 0;
    const keywords = (q.keywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
    if (keywords.length === 0) {
      return text.length >= 20 ? q.points : Math.round(q.points * 0.5);
    }
    const matched = keywords.filter((kw) => text.includes(kw)).length;
    const ratio = matched / keywords.length;
    return Math.round(ratio * q.points);
  }

  return 0;
}

export function scoreInitialQuestion(
  q: InitialQuestion,
  answer: SumatifAnswerValue | undefined
): number {
  if (answer === undefined || answer === null) return 0;
  const qType = getInitialQuestionType(q);
  if (qType === 'pg' && !q.correctOptionId) {
    const chosen = (q.options || []).find((o) => o.id === answer);
    return chosen?.score ?? 0;
  }
  const maxPts = getInitialQuestionMaxScore(q);
  return scoreSumatifQuestion(
    {
      id: q.id,
      type: qType,
      prompt: q.prompt,
      points: maxPts,
      options: q.options?.map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: q.correctOptionId,
      correctOptionIds: q.correctOptionIds,
      statements: q.statements,
      matchingPairs: q.matchingPairs,
      keywords: q.keywords,
      rubricHint: q.rubricHint,
    },
    answer
  );
}

export function computeStage1Scores(
  pkg: AssessmentPackage,
  answers: Record<string, SumatifAnswerValue>
): { score: number; maxScore: number; percent: number; level: ReadinessLevel } {
  let score = 0;
  let maxScore = 0;
  for (const q of pkg.initialQuestions) {
    maxScore += getInitialQuestionMaxScore(q);
    score += scoreInitialQuestion(q, answers[q.id]);
  }
  const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 100;
  const level = determineReadinessLevel(percent, pkg);
  return { score, maxScore, percent, level };
}

export function computeFormativeQuestionScores(
  pkg: AssessmentPackage,
  answers: Record<string, SumatifAnswerValue>
): { score: number; maxScore: number } {
  const qs = pkg.formative.questions || [];
  let score = 0;
  let maxScore = 0;
  for (const q of qs) {
    maxScore += q.points || 0;
    score += scoreSumatifQuestion(q, answers[q.id]);
  }
  return { score, maxScore };
}

export function computeAttemptSumatifScores(
  pkg: AssessmentPackage,
  answers: Record<string, SumatifAnswerValue>,
  uraianOverrides?: Record<string, number>
): { autoScore: number; finalScore: number; maxScore: number; uraianScores: Record<string, number> } {
  let maxScore = 0;
  let autoScore = 0;
  let finalScore = 0;
  const uraianScores: Record<string, number> = {};

  for (const q of pkg.sumatifQuestions) {
    maxScore += q.points;
    const basePts = scoreSumatifQuestion(q, answers[q.id]);
    autoScore += basePts;
    if (q.type === 'uraian') {
      const effectivePts =
        uraianOverrides && typeof uraianOverrides[q.id] === 'number'
          ? Math.max(0, Math.min(q.points, uraianOverrides[q.id]))
          : basePts;
      uraianScores[q.id] = effectivePts;
      finalScore += effectivePts;
    } else {
      finalScore += basePts;
    }
  }

  return { autoScore, finalScore, maxScore, uraianScores };
}

export function isPackageTargetForStudent(pkg: AssessmentPackage, studentKelas?: string): boolean {
  if (!pkg.kelasTarget || pkg.kelasTarget.toLowerCase().includes('semua')) {
    if (pkg.kelasTarget.toLowerCase().includes('kelas x') && studentKelas) {
      return studentKelas.trim().toUpperCase().startsWith('X ');
    }
    if (pkg.kelasTarget.toLowerCase().includes('kelas xi') && studentKelas) {
      return studentKelas.trim().toUpperCase().startsWith('XI ');
    }
    if (pkg.kelasTarget.toLowerCase().includes('kelas xii') && studentKelas) {
      return studentKelas.trim().toUpperCase().startsWith('XII ');
    }
    return true;
  }
  if (!studentKelas) return true;
  return pkg.kelasTarget.trim().toLowerCase() === studentKelas.trim().toLowerCase();
}

export function getAllAvailableClasses(db: AppDatabase): string[] {
  const set = new Set<string>(db.classes && db.classes.length > 0 ? db.classes : DEFAULT_SCHOOL_CLASSES);
  for (const u of db.users) {
    if (u.role === 'murid' && u.kelas && u.kelas.trim()) {
      set.add(u.kelas.trim());
    }
  }
  for (const p of db.packages) {
    if (p.kelasTarget && p.kelasTarget.trim() && !p.kelasTarget.toLowerCase().includes('semua')) {
      set.add(p.kelasTarget.trim());
    }
  }
  return Array.from(set).sort((a, b) => {
    const rank = (s: string) => {
      const up = s.toUpperCase();
      if (up.startsWith('X ')) return 1;
      if (up.startsWith('XI ')) return 2;
      if (up.startsWith('XII ')) return 3;
      return 4;
    };
    const diff = rank(a) - rank(b);
    return diff !== 0 ? diff : a.localeCompare(b, 'id');
  });
}

const TEAM_COLORS = [
  'bg-[#0f2942]',
  'bg-teal-700',
  'bg-indigo-700',
  'bg-sky-700',
  'bg-emerald-700',
  'bg-slate-700',
];

export function getTeamColorClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return TEAM_COLORS[hash % TEAM_COLORS.length];
}

export function getTeamMonogram(label: string): string {
  const clean = label.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'KL';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

