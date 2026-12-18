'use strict';
// UI strings (English / Bahasa Indonesia). Loaded as a plain script -> window.NWI18n, or require() in tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NWI18n = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const STRINGS = {
    en: {
      'tab.personal': 'Personal', 'tab.business': 'Business',
      'tab.personal.title': 'Personal (Ctrl+1)', 'tab.business.title': 'Business (Ctrl+2)',
      'btn.blur': 'Hide chats (Ctrl+Shift+B)', 'btn.lock': 'Lock (Ctrl+Shift+L)', 'btn.settings': 'Settings (Ctrl+,)',
      'err.title.personal': "Can't reach WhatsApp", 'err.title.business': "Can't reach WhatsApp Business",
      'err.text': 'Check your internet connection, then try again.',
      'err.offline': 'Network connection lost. WhatsApp needs an internet connection.',
      'err.noOffline': "Offline mode isn't available. Try again when you're online.",
      'err.noCache': 'No cached content found. Connect to the internet and try again.',
      'err.offlineFail': "Couldn't open offline mode. Try again when you're online.",
      'err.retry': 'Try again', 'err.offlineBtn': 'Open offline',
      'lock.title': 'Locked', 'lock.text': 'Enter your PIN to open this account.', 'lock.ph': 'PIN', 'lock.btn': 'Unlock',
      'lock.empty': 'Enter your PIN.', 'lock.wrong': 'Wrong PIN.', 'lock.wait': 'Too many attempts. Try again in {s}s.',
      'set.title': 'Settings', 'set.notifications': 'Notifications', 'set.privacy': 'Privacy', 'set.blur': 'Blur chats',
      'blur.all_hover': 'Everything, reveal on hover', 'blur.all_always': 'Everything, always',
      'blur.chat_hover': 'Messages only, reveal on hover', 'blur.off': 'Off',
      'set.blurHint': 'Everything covers names, photos, previews and messages. Messages only covers message bubbles and the last-message preview. The change shows right away; Save keeps it.',
      'set.blurFocus': 'Blur when the window loses focus',
      'set.lock': 'App lock',
      'set.lockHint': 'A PIN puts an account behind a lock screen. Accounts lock when the window is hidden or after inactivity. PINs apply immediately.',
      'pin.none': 'No PIN', 'pin.on': 'PIN on', 'pin.set': 'Set PIN', 'pin.change': 'Change', 'pin.remove': 'Remove',
      'set.autolock': 'Auto-lock after inactivity', 'autolock.off': 'Off', 'autolock.n': '{n} min',
      'set.appearance': 'Appearance', 'set.dark': 'Dark mode', 'set.language': 'Language', 'lang.auto': 'Automatic',
      'set.window': 'Window and startup',
      'set.closeTray': 'Keep running in the tray when closed', 'set.minTray': 'Minimize to tray',
      'set.startLogin': 'Start when I log in', 'set.preloadBiz': 'Load Business at startup',
      'set.preloadHint': "Turn off to save memory. Business then loads when you first open its tab, so you won't get its notifications until then.",
      'set.maintenance': 'Maintenance', 'set.clearCache': 'Clear cache', 'set.restart': 'Restart app',
      'set.clearHint': 'Clearing the cache keeps you signed in.',
      'set.cancel': 'Cancel', 'set.save': 'Save changes',
      'pin.dlg.set': 'Set a PIN', 'pin.dlg.change': 'Change PIN', 'pin.dlg.remove': 'Remove PIN',
      'pin.current': 'Current PIN', 'pin.new': 'New PIN (4–12 digits)', 'pin.repeat': 'Repeat PIN', 'pin.confirm': 'Confirm',
      'pin.err.invalid': 'Use 4 to 12 digits.', 'pin.err.mismatch': "The PINs don't match.",
      'pin.err.wrong': 'Current PIN is wrong.', 'pin.err.exists': 'This account already has a PIN.',
      'pin.err.none': 'This account has no PIN.', 'pin.err.wait': 'Too many attempts. Try again in {s}s.',
      'pin.saved': 'PIN saved.', 'pin.removed': 'PIN removed.',
      'toast.saved': 'Settings saved.', 'toast.saveFail': "Couldn't save settings: {e}",
      'toast.cacheCleared': 'Cache cleared. Reloading…', 'toast.cacheFail': "Couldn't clear the cache: {e}",
      'toast.needPin': 'Set a PIN first to use the lock.',
      'toast.blurOn': 'Chats hidden', 'toast.blurOff': 'Chats visible',
      'mem.text': 'High memory usage. Restart to free it up.', 'mem.dismiss': 'Dismiss', 'mem.restart': 'Restart now',
    },
    id: {
      'tab.personal': 'Pribadi', 'tab.business': 'Bisnis',
      'tab.personal.title': 'Pribadi (Ctrl+1)', 'tab.business.title': 'Bisnis (Ctrl+2)',
      'btn.blur': 'Sembunyikan chat (Ctrl+Shift+B)', 'btn.lock': 'Kunci (Ctrl+Shift+L)', 'btn.settings': 'Pengaturan (Ctrl+,)',
      'err.title.personal': 'WhatsApp tidak terjangkau', 'err.title.business': 'WhatsApp Business tidak terjangkau',
      'err.text': 'Periksa koneksi internet, lalu coba lagi.',
      'err.offline': 'Koneksi terputus. WhatsApp membutuhkan internet.',
      'err.noOffline': 'Mode offline tidak tersedia. Coba lagi saat online.',
      'err.noCache': 'Tidak ada konten tersimpan. Sambungkan internet lalu coba lagi.',
      'err.offlineFail': 'Gagal membuka mode offline. Coba lagi saat online.',
      'err.retry': 'Coba lagi', 'err.offlineBtn': 'Buka offline',
      'lock.title': 'Terkunci', 'lock.text': 'Masukkan PIN untuk membuka akun ini.', 'lock.ph': 'PIN', 'lock.btn': 'Buka',
      'lock.empty': 'Masukkan PIN.', 'lock.wrong': 'PIN salah.', 'lock.wait': 'Terlalu banyak percobaan. Coba lagi dalam {s} dtk.',
      'set.title': 'Pengaturan', 'set.notifications': 'Notifikasi', 'set.privacy': 'Privasi', 'set.blur': 'Blur chat',
      'blur.all_hover': 'Semua, buka saat diarahkan', 'blur.all_always': 'Semua, selalu',
      'blur.chat_hover': 'Hanya pesan, buka saat diarahkan', 'blur.off': 'Mati',
      'set.blurHint': 'Semua mencakup nama, foto, pratinjau, dan pesan. Hanya pesan mencakup bubble pesan dan pratinjau pesan terakhir. Perubahan langsung terlihat; Simpan untuk menyimpannya.',
      'set.blurFocus': 'Blur saat jendela tidak difokuskan',
      'set.lock': 'Kunci aplikasi',
      'set.lockHint': 'PIN menaruh akun di balik layar kunci. Akun terkunci saat jendela disembunyikan atau setelah tidak aktif. PIN langsung berlaku.',
      'pin.none': 'Tanpa PIN', 'pin.on': 'PIN aktif', 'pin.set': 'Atur PIN', 'pin.change': 'Ubah', 'pin.remove': 'Hapus',
      'set.autolock': 'Kunci otomatis saat tidak aktif', 'autolock.off': 'Mati', 'autolock.n': '{n} mnt',
      'set.appearance': 'Tampilan', 'set.dark': 'Mode gelap', 'set.language': 'Bahasa', 'lang.auto': 'Otomatis',
      'set.window': 'Jendela dan startup',
      'set.closeTray': 'Tetap berjalan di tray saat ditutup', 'set.minTray': 'Minimalkan ke tray',
      'set.startLogin': 'Mulai saat saya login', 'set.preloadBiz': 'Muat Bisnis saat startup',
      'set.preloadHint': 'Matikan untuk menghemat memori. Bisnis baru dimuat saat tabnya dibuka pertama kali, jadi notifikasinya tidak masuk sebelum itu.',
      'set.maintenance': 'Pemeliharaan', 'set.clearCache': 'Hapus cache', 'set.restart': 'Mulai ulang',
      'set.clearHint': 'Menghapus cache tidak membuat kamu keluar dari akun.',
      'set.cancel': 'Batal', 'set.save': 'Simpan perubahan',
      'pin.dlg.set': 'Atur PIN', 'pin.dlg.change': 'Ubah PIN', 'pin.dlg.remove': 'Hapus PIN',
      'pin.current': 'PIN saat ini', 'pin.new': 'PIN baru (4–12 angka)', 'pin.repeat': 'Ulangi PIN', 'pin.confirm': 'Konfirmasi',
      'pin.err.invalid': 'Gunakan 4 sampai 12 angka.', 'pin.err.mismatch': 'PIN tidak sama.',
      'pin.err.wrong': 'PIN saat ini salah.', 'pin.err.exists': 'Akun ini sudah punya PIN.',
      'pin.err.none': 'Akun ini belum punya PIN.', 'pin.err.wait': 'Terlalu banyak percobaan. Coba lagi dalam {s} dtk.',
      'pin.saved': 'PIN tersimpan.', 'pin.removed': 'PIN dihapus.',
      'toast.saved': 'Pengaturan tersimpan.', 'toast.saveFail': 'Gagal menyimpan pengaturan: {e}',
      'toast.cacheCleared': 'Cache dihapus. Memuat ulang…', 'toast.cacheFail': 'Gagal menghapus cache: {e}',
      'toast.needPin': 'Atur PIN dulu untuk memakai kunci.',
      'toast.blurOn': 'Chat disembunyikan', 'toast.blurOff': 'Chat terlihat',
      'mem.text': 'Pemakaian memori tinggi. Mulai ulang untuk melepaskannya.', 'mem.dismiss': 'Tutup', 'mem.restart': 'Mulai ulang',
    },
  };

  function translate(lang, key, vars) {
    const table = STRINGS[lang] || STRINGS.en;
    let text = table[key] ?? STRINGS.en[key] ?? key;
    if (vars) for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value));
    return text;
  }

  return { STRINGS, translate };
});
