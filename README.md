# 🎮 TYPETIPES# ⌨️ TypeSpeed - Website Typing Test



A modern typing test application built with Next.js, TypeScript, and Firebase.Website typing test modern seperti **MonkeyType** yang dibangun dengan **Next.js**, **TypeScript**, **Firebase Authentication**, dan **Firestore**.



## ✨ Features![TypeSpeed](https://img.## 📝 Lisensi

Project ini dibuat untuk keperluan edukasi dan tugas Cloud Computing.

## 👨‍💻 Author

Dibuat dengan ❤️ oleh Ilham Fahrozi untuk tugas Cloud Computing Semester 5

**GitHub Repository**: [Ilhamfahrozi/typetipes](https://github.com/Ilhamfahrozi/typetipes)

---

**Happy Typing! ⌨️🚀**

### 🎯 Latest Updates

- ✅ Timer starts on first keypress (no rush!)
- ✅ Character display shows correct/total typed
- ✅ Word mode counts actual words (not characters)
- ✅ Accurate word completion detection
- ✅ Fixed all timing and calculation bugs
- ✅ Custom mode with no time limit

#   t y p e t i p e sadge/TypeSpeed-v1.0-yellow?style=for-the-badge) ![Next.js](https://img.shields.io/badge/Next.js-14-black?style=for-the-badge) ![Firebase](https://img.shields.io/badge/Firebase-10-orange?style=for-the-badge)



- 🏆 **Ranked Mode** - Compete on global leaderboard## ✨ Fitur Lengkap

- ✏️ **Custom Mode** - Practice with your own texts

- ⏱️ **Time & Word Modes** - Flexible test options### 🎯 Test Modes

- 📊 **Detailed Stats** - Track your progress- ⏱️ **Time Mode**: Test kecepatan dalam 15s, 30s, 60s, atau 120s

- 📸 **User Profiles** - Upload photos and customize profile- 📝 **Words Mode**: Ketik 10, 25, 50, atau 100 kata secepat mungkin

- 🔥 **Real-time Leaderboard** - See top performers

- 📝 **Custom Drafts** - Create and share text drafts### 🔐 Authentication & User Management

- 🎨 **Gaming UI** - Modern, responsive design- Registrasi dengan email & password

- Login sistem yang aman

## 🚀 Tech Stack- User profile management

- Session handling

- **Frontend**: Next.js 14, React 18, TypeScript

- **Styling**: Tailwind CSS### 📊 Real-time Statistics

- **Backend**: Firebase (Auth + Firestore)- **WPM** (Words Per Minute) secara live

- **Deployment**: Vercel- **Accuracy** percentage real-time

- Character-by-character validation

## 🛠️ Installation- Visual feedback (hijau = benar, merah = salah)

- Progress bar dinamis

```bash

# Clone repository### 🏆 Leaderboard System

git clone <your-repo-url>- Global rankings untuk semua user

- Filter by: Today, Week, Month, All-Time

# Install dependencies- Personal rank tracking

npm install- Best score highlighting

- Competitive features

# Setup environment variables

# Create .env.local and add:### 🎨 Modern UI/UX (MonkeyType Style)

# NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key- **Full Dark Mode** dengan color scheme profesional

# NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_auth_domain- Smooth animations (fade-in, slide-in)

# NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id- Responsive design (desktop, tablet, mobile)

# NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_storage_bucket- Keyboard shortcuts (Tab, Esc)

# NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id- Interactive elements dengan hover effects

# NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id

### 💾 Data Persistence

# Run development server- Semua hasil test tersimpan di Firestore

npm run dev- Best score tracking otomatis

```- Complete test history

- User statistics

## 📦 Build

## 🛠️ Teknologi

```bash

npm run build- **Next.js 14** - React Framework

npm start- **TypeScript** - Type Safety

```- **Tailwind CSS** - Styling

- **Firebase Authentication** - User Management

## 📄 License- **Cloud Firestore** - Database



MIT License## 📋 Prasyarat



## 👨‍💻 AuthorSebelum memulai, pastikan Anda sudah menginstall:



Made with ❤️- **Node.js** (versi 18 atau lebih baru) - [Download di sini](https://nodejs.org/)

- **npm** atau **yarn** (terinstall otomatis dengan Node.js)
- Akun **Firebase** (gratis) - [Daftar di sini](https://firebase.google.com/)
- **Git** (optional, untuk version control)

## 🔧 Setup Firebase

### 1. Buat Project Firebase

1. Kunjungi [Firebase Console](https://console.firebase.google.com/)
2. Klik **"Add project"** atau **"Tambahkan project"**
3. Beri nama project Anda (misalnya: `typing-test-app`)
4. Ikuti langkah-langkah setup hingga selesai

### 2. Aktifkan Authentication

1. Di Firebase Console, pilih project Anda
2. Klik menu **"Authentication"** di sidebar kiri
3. Klik tab **"Sign-in method"**
4. Aktifkan **"Email/Password"** provider
5. Klik **"Save"**

### 3. Buat Firestore Database

1. Di Firebase Console, klik menu **"Firestore Database"**
2. Klik **"Create database"**
3. Pilih **"Start in test mode"** (untuk development)
4. Pilih lokasi server terdekat
5. Klik **"Enable"**

### 4. Dapatkan Firebase Config

1. Di Firebase Console, klik ⚙️ (Settings) > **"Project settings"**
2. Scroll ke bawah ke bagian **"Your apps"**
3. Klik icon **"</>  (Web)"** untuk membuat web app
4. Beri nama app Anda
5. Copy semua konfigurasi Firebase yang muncul (apiKey, authDomain, dll)

## 🚀 Instalasi & Menjalankan Aplikasi

### 1. Install Dependencies

Buka terminal di folder project ini dan jalankan:

```bash
npm install
```

### 2. Setup Environment Variables

1. Copy file `.env.example` menjadi `.env.local`:

```bash
copy .env.example .env.local
```

2. Buka file `.env.local` dan isi dengan kredensial Firebase Anda:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXX
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789012
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789012:web:abcdef123456
```

### 3. Jalankan Development Server

```bash
npm run dev
```

Aplikasi akan berjalan di **http://localhost:3000**

### 4. Build untuk Production

```bash
npm run build
npm start
```

## 📱 Cara Menggunakan

1. **Register/Login**: Buka http://localhost:3000 dan buat akun baru atau login
2. **Set Target WPM**: Tentukan target kecepatan mengetik Anda (misalnya 50 WPM)
3. **Mulai Test**: Klik tombol "Mulai Test"
4. **Ketik**: Ketik kata-kata yang muncul seakurat dan secepat mungkin
5. **Lihat Hasil**: Setelah selesai, lihat WPM, accuracy, dan statistik lainnya
6. **Test Lagi**: Klik "Test Lagi" untuk mencoba lagi

## 🌐 Hosting ke Internet

### Option 1: Vercel (RECOMMENDED - Gratis & Mudah)

1. Push code Anda ke GitHub
2. Kunjungi [Vercel](https://vercel.com)
3. Login dengan GitHub
4. Klik **"Add New Project"**
5. Import repository GitHub Anda
6. Tambahkan environment variables (semua `NEXT_PUBLIC_*`)
7. Klik **"Deploy"**

Vercel akan memberikan URL gratis seperti: `https://your-app.vercel.app`

### Option 2: Firebase Hosting

```bash
npm install -g firebase-tools
firebase login
firebase init hosting
npm run build
firebase deploy
```

### Option 3: Netlify

1. Push code ke GitHub
2. Kunjungi [Netlify](https://netlify.com)
3. Klik **"Add new site"** > **"Import an existing project"**
4. Pilih repository GitHub Anda
5. Set build command: `npm run build`
6. Set publish directory: `.next`
7. Tambahkan environment variables
8. Deploy!

## 📂 Struktur Project

```
typing-test-app/
├── pages/
│   ├── _app.tsx          # App wrapper
│   ├── _document.tsx     # HTML document
│   ├── index.tsx         # Halaman login/register
│   └── typing-test.tsx   # Halaman typing test
├── lib/
│   └── firebase.ts       # Firebase configuration
├── styles/
│   └── globals.css       # Global styles dengan Tailwind
├── package.json          # Dependencies
├── tsconfig.json         # TypeScript config
├── tailwind.config.js    # Tailwind config
├── next.config.js        # Next.js config
└── .env.local           # Environment variables (jangan di-commit!)
```

## 🔒 Keamanan Firestore

Untuk production, ubah Firestore rules menjadi:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users collection
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Results collection
    match /results/{resultId} {
      allow read: if request.auth != null && request.auth.uid == resource.data.userId;
      allow create: if request.auth != null && request.auth.uid == request.resource.data.userId;
      allow update, delete: if request.auth != null && request.auth.uid == resource.data.userId;
    }
  }
}
```

## 🎨 Kustomisasi

### Mengubah Warna

Edit `tailwind.config.js`:

```javascript
theme: {
  extend: {
    colors: {
      primary: '#your-color',
      secondary: '#your-color',
    },
  },
}
```

### Menambah/Mengubah Kata

Edit array `WORDS` di `pages/typing-test.tsx`

### Mengubah Jumlah Kata per Test

Edit nilai `wordCount` di fungsi `generateText()` di `pages/typing-test.tsx`

## 🐛 Troubleshooting

### Error: "Cannot find module 'firebase/app'"

Jalankan: `npm install`

### Error: Firebase config tidak terbaca

Pastikan file `.env.local` ada dan semua variabel diawali dengan `NEXT_PUBLIC_`

### Port 3000 sudah digunakan

Jalankan dengan port berbeda: `npm run dev -- -p 3001`

### Build error

1. Hapus folder `.next`: `rm -rf .next`
2. Install ulang: `npm install`
3. Build lagi: `npm run build`

## 📝 Lisensi

Project ini dibuat untuk keperluan edukasi.

## 👨‍💻 Author

Dibuat dengan ❤️ untuk tugas Cloud Computing

---

**Happy Typing! ⌨️🚀**
#   t y p e t i p e s 
 
 