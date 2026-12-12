//! Client-wide typing notifications (`m.typing`): listens to `SyncTypingEvent` for every joined room, strips our own user id,
//! and emits `OLAY_YAZIYOR` (`"yaziyor-guncellendi"`) with `{ odaId, kisiler }`. No local timeout is needed because the server
//! always sends the current full list of typing users.
//! İstemci genelinde yazıyor bildirimleri (`m.typing`): katılınan tüm odalar için `SyncTypingEvent` dinler, kendi kullanıcı kimliğimizi
//! çıkarır ve `{ odaId, kisiler }` ile `OLAY_YAZIYOR` (`"yaziyor-guncellendi"`) yayınlar. Yerel zaman aşımı gerekmez; sunucu zaten
//! yazanların güncel tam listesini yollar.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

use matrix_sdk::{
    ruma::{events::typing::SyncTypingEvent, OwnedRoomId, OwnedUserId},
    Client, Room, RoomState,
};
use tauri::{AppHandle, Emitter};
use tokio::task::JoinHandle;

use crate::{
    matrix::zaman::{kisi_bilgisi, OLAY_YAZIYOR},
    tipler::YaziyorGuncelleme,
};

/// Registers a client-wide `SyncTypingEvent` handler and keeps its drop guard alive for the lifetime of the sync task.
/// When `esitleme::durdur` aborts this task (logout / account switch), the guard removes the handler from the client so
/// parked accounts never leak typing events or accumulate duplicate handlers on return.
/// İstemci genelinde `SyncTypingEvent` işleyicisi kaydeder ve korumasını eşitleme görevinin ömrü boyunca canlı tutar.
/// `esitleme::durdur` bu görevi durdurunca (çıkış / hesap değişimi) koruma işleyiciyi istemciden kaldırır; park edilmiş
/// hesaplar yazıyor olayı sızdırmaz ve dönüşte çift işleyici birikmez.
pub fn izle(app: AppHandle, client: Client) -> JoinHandle<()> {
    tokio::spawn(async move {
        // Tracks `(generation, last_user_ids)` per room to skip redundant emits (e.g. repeated empty `[]` on sync)
        // and prevent an older async member-lookup from overwriting a newer typing update.
        // Oda başına `(nesil, son_kullanici_idleri)` tutar: gereksiz tekrar yayınlarını (ör. eşitlemede yinelenen boş `[]`)
        // atlar ve yavaş bir eski üye sorgusunun daha yeni yazıyor güncellemesini ezmesini önler.
        let durum: Arc<Mutex<HashMap<OwnedRoomId, (u64, Vec<OwnedUserId>)>>> = Arc::new(Mutex::new(HashMap::new()));
        let handle = client.add_event_handler(move |ev: SyncTypingEvent, room: Room| {
            let app = app.clone();
            let durum = durum.clone();
            async move {
                if room.state() != RoomState::Joined {
                    return;
                }
                let ben = room.own_user_id();
                let mut idler: Vec<OwnedUserId> = Vec::with_capacity(ev.content.user_ids.len());
                for uid in ev.content.user_ids {
                    if uid.as_str() == ben.as_str() || idler.iter().any(|x| x == &uid) {
                        continue;
                    }
                    idler.push(uid);
                }

                let oda_rid = room.room_id().to_owned();
                let nesil = {
                    let mut harita = durum.lock().unwrap_or_else(|e| e.into_inner());
                    if let Some((onceki_nesil, onceki_idler)) = harita.get_mut(&oda_rid) {
                        if *onceki_idler == idler {
                            return;
                        }
                        *onceki_nesil += 1;
                        let n = *onceki_nesil;
                        if idler.is_empty() {
                            onceki_idler.clear();
                        } else {
                            *onceki_idler = idler.clone();
                        }
                        n
                    } else if idler.is_empty() {
                        // Nobody was typing before and nobody is typing now: nothing to emit.
                        // Önceden de yazan yoktu şimdi de yok: yayınlayacak bir şey yok.
                        return;
                    } else {
                        harita.insert(oda_rid.clone(), (1, idler.clone()));
                        1
                    }
                };

                let mut kisiler = Vec::with_capacity(idler.len());
                for uid in &idler {
                    kisiler.push(kisi_bilgisi(&room, uid).await);
                }

                // Drop stale async completions if a newer typing event arrived for this room meanwhile.
                // Bu arada aynı oda için daha yeni bir yazıyor olayı geldiyse eski async sonucu at.
                let guncel = {
                    let mut harita = durum.lock().unwrap_or_else(|e| e.into_inner());
                    let ayni = harita.get(&oda_rid).is_some_and(|(n, _)| *n == nesil);
                    if ayni && idler.is_empty() {
                        harita.remove(&oda_rid);
                    }
                    ayni
                };
                if !guncel {
                    return;
                }

                let _ = app.emit(
                    OLAY_YAZIYOR,
                    YaziyorGuncelleme {
                        oda_id: oda_rid.to_string(),
                        kisiler,
                    },
                );
            }
        });
        let _koruma = client.event_handler_drop_guard(handle);
        std::future::pending::<()>().await;
    })
}
