// One menu at a time. The dock's buttons stay in reach while a menu stands open, so holding "Ara" used to lay the recent chats over the "+" menu (user, 2026-12-31).
// Whatever opens beside a button says so here, and the one that stood open closes first.
// Aynı anda tek menü. Menü açıkken dock'un düğmeleri erişilebilir kalır; "Ara"yı basılı tutmak son sohbetleri "+" menüsünün üstüne seriyordu
// (kullanıcı, 2026-12-31). Düğmenin yanında açılan her şey bunu buraya söyler, açık duran önce kapanır.
let acikOlan: (() => void) | null = null;

export function tekMenu(kapat: () => void) {
  const onceki = acikOlan;
  acikOlan = kapat;
  // Closing one that is closed already does nothing · Zaten kapalı olanı kapatmak bir şey yapmaz
  if (onceki && onceki !== kapat) onceki();
}
