//! Everything that talks to Matrix. Each file is one concern; `komutlar.rs` only calls into these.
//! Matrix ile konuşan her şey. Her dosya tek bir konu; `komutlar.rs` yalnızca bunları çağırır.
pub mod alan_yonetimi;
pub mod alanlar;
pub mod arama;
pub mod bildirim_modu;
pub mod cihaz_giris;
pub mod kayit;
pub mod dizin;
pub mod ec;
pub mod engelleme;
pub mod esitleme;
pub mod eylemler;
pub mod galeri;
#[cfg(all(test, target_os = "linux"))]
mod gercek_sunucu;
pub mod hesaplar;
pub mod kuyruk;
pub mod medya;
pub mod istekler;
pub mod kesif;
pub mod oda_kurali;
pub mod odalar;
pub mod olusturma;
pub mod onay;
pub mod onizleme;
pub mod onyukle;
pub mod oturum;
pub mod paketler;
pub mod profil;
pub mod sifreleme;
pub mod taslak;
pub mod uyeler;
pub mod yerel_arama;
pub mod zaman;
pub mod olay_bilgisi;
pub mod yazanlar;
pub mod gizlilik;

use std::sync::Arc;

use matrix_sdk::{
    event_cache::{EventCacheDropHandles, EventCacheError, RoomEventCache},
    Room,
};

/// The messages of a room we already have, without opening its timeline. Keep the second value alive for as long as the cache is used.
/// Odanın elimizdeki mesajları, çizelgesini açmadan. İkinci değer, önbellek kullanıldığı sürece elde tutulmalıdır.
pub async fn oda_onbellegi(room: &Room) -> Result<(RoomEventCache, Arc<EventCacheDropHandles>), EventCacheError> {
    let client = room.client();
    // Always there: we never switch the cache off when building the client. · Hep vardır: istemciyi kurarken önbelleği kapatmıyoruz.
    let onbellek = client.event_cache().ok_or_else(|| EventCacheError::RoomNotFound { room_id: room.room_id().to_owned() })?;
    onbellek.room(room.room_id()).await
}
