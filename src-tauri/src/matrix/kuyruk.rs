//! Keeps the rooms' send queues alive, and gets rid of messages that can never be sent.
//! Odaların gönderim kuyruklarını ayakta tutar ve hiç gönderilemeyecek mesajlardan kurtulmayı sağlar.
//!
//! The SDK switches a room's queue OFF after any error and leaves turning it on again to the app; a message it calls "wedged"
//! (file too large, forbidden...) additionally blocks everything queued behind it until it is retried or removed.
//! SDK her hatadan sonra odanın kuyruğunu KAPATIR, yeniden açmayı uygulamaya bırakır; "wedged" dediği mesaj (dosya çok büyük,
//! yasak...) ayrıca yeniden denenene ya da kaldırılana dek arkasındaki her şeyi bekletir.

use std::{sync::Arc, time::Duration};

use matrix_sdk::{
    ruma::{
        events::{room::message::Relation, AnyMessageLikeEventContent},
        RoomId,
    },
    send_queue::LocalEchoContent,
    Client, QueueWedgeError, Room,
};
use matrix_sdk_ui::Timeline;
use tokio::task::{JoinHandle, JoinSet};
use tracing::warn;

use crate::hata::{Hata, Sonuc};

/// Resumes what an earlier run left behind and re-opens a room's queue after a passing failure (network, server busy).
/// Önceki çalışmadan kalanı sürdürür; geçici hatadan (ağ, meşgul sunucu) sonra odanın kuyruğunu yeniden açar.
pub fn izle(client: Client) -> JoinHandle<()> {
    tokio::spawn(async move {
        let mut hatalar = client.send_queue().subscribe_errors();
        client.send_queue().enable_upload_progress(true);
        eskileri_dene(&client).await;
        client.send_queue().respawn_tasks_for_rooms_with_unsent_requests().await;
        let mut bekleme = tokio::time::Duration::from_secs(5);
        let mut son = tokio::time::Instant::now();
        // The pauses belong to this task: each holds the client, so on its own one would keep a closed session alive and send its messages
        // a second time. · Aralar bu göreve aittir: her biri istemciyi tutar; başıboş olsa kapanmış oturumu yaşatır, mesajlarını ikinci kez yollardı.
        let mut aralar = JoinSet::new();
        loop {
            let hata = tokio::select! {
                h = hatalar.recv() => h,
                Some(_) = aralar.join_next() => continue,
            };
            let oda_id = match hata {
                // A refused message stays at the head, marked on the screen, until the user retries or deletes it. What the screen cannot
                // mark is dropped here. · Geri çevrilen mesaj, kullanıcı yeniden deneyene ya da silene dek ekranda işaretli olarak başta
                // kalır. Ekranın işaretleyemediği burada bırakılır.
                Ok(h) => {
                    if let Some(oda) = client.get_room(&h.room_id).filter(|_| !h.is_recoverable) {
                        if gorunmeyeni_birak(&oda).await {
                            oda.send_queue().set_enabled(true);
                            continue;
                        }
                    }
                    h.room_id
                }
                // Errors were missed, so some rooms may sit with their queue off: re-open all of them after a pause.
                // Hatalar kaçırıldı; bazı odaların kuyruğu kapalı kalmış olabilir: biraz sonra hepsini yeniden aç.
                Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => {
                    let c = client.clone();
                    aralar.spawn(async move {
                        tokio::time::sleep(Duration::from_secs(10)).await;
                        c.send_queue().set_enabled(true).await;
                    });
                    continue;
                }
                Err(_) => break,
            };
            // Back off while it keeps failing, so a dead network is not hammered. · Hata sürdükçe aralığı aç; ölü ağ dövülmesin.
            bekleme = if son.elapsed() > Duration::from_secs(120) { Duration::from_secs(5) } else { (bekleme * 2).min(Duration::from_secs(60)) };
            son = tokio::time::Instant::now();
            let (c, sure) = (client.clone(), bekleme);
            aralar.spawn(async move {
                tokio::time::sleep(sure).await;
                if let Some(oda) = c.get_room(&oda_id) {
                    oda.send_queue().set_enabled(true);
                }
            });
        }
    })
}

/// Does the timeline draw a row for this, with "not sent" and its retry / delete on it? A reaction, an edit or a vote has none: refused, it
/// would hold the room's queue forever and nobody could see why.
/// Çizelge bunun için, üstünde "gönderilemedi" ve yeniden dene / sil olan bir satır çiziyor mu? Tepkinin, düzeltmenin, oyun satırı yoktur:
/// geri çevrilince odanın kuyruğunu sonsuza dek tutar, nedenini de kimse göremezdi.
fn satiri_var(icerik: &AnyMessageLikeEventContent) -> bool {
    use AnyMessageLikeEventContent as I;
    match icerik {
        I::RoomMessage(m) => !matches!(m.relates_to, Some(Relation::Replacement(_))),
        I::Sticker(_) | I::UnstablePollStart(_) => true,
        _ => false,
    }
}

/// Drops the refused entries of a room that have no row of their own. True when something was dropped.
/// Odanın geri çevrilmiş, kendi satırı olmayan kayıtlarını bırakır. Bir şey bırakıldıysa true.
async fn gorunmeyeni_birak(oda: &Room) -> bool {
    let Ok((yankilar, _)) = oda.send_queue().subscribe().await else { return false };
    let mut birakildi = false;
    for y in yankilar {
        let sonuc = match y.content {
            LocalEchoContent::Event { serialized_event, send_handle, send_error: Some(_) }
                if serialized_event.deserialize().is_ok_and(|i| !satiri_var(&i)) =>
            {
                warn!("sunucu geri çevirdi, bırakıldı: {}", serialized_event.raw().1);
                send_handle.abort().await
            }
            LocalEchoContent::Redaction { send_handle, send_error: Some(_), .. } => {
                warn!("sunucu silme isteğini geri çevirdi, bırakıldı");
                send_handle.abort().await
            }
            _ => continue,
        };
        birakildi |= sonuc.unwrap_or(false);
    }
    birakildi
}

/// Gives what an earlier run left refused one more try: a permission may be back, a server's bad moment is over. Refused again, it is
/// handled like any other. A file over the limit is not uploaded again at every start.
/// Önceki çalışmadan geri çevrilmiş kalana bir şans daha verir: yetki geri gelmiş, sunucunun kötü anı geçmiş olabilir. Yine çevrilirse
/// ötekiler gibi ele alınır. Sınırı aşan dosya her açılışta yeniden yüklenmez.
pub async fn eskileri_dene(client: &Client) {
    let Ok(odalar) = client.send_queue().local_echoes().await else { return };
    for (oda_id, yankilar) in odalar {
        for y in yankilar {
            match y.content {
                LocalEchoContent::Event { send_handle, send_error: Some(QueueWedgeError::GenericApiError { msg }), .. }
                    if !msg.contains("M_TOO_LARGE") =>
                {
                    if let Err(e) = send_handle.unwedge().await {
                        warn!("eski gönderim yeniden denenemedi: {e}");
                    }
                }
                _ => {}
            }
        }
        // What cannot be retried and has no row · Yeniden denenemeyen ve satırı olmayan
        if let Some(oda) = client.get_room(&oda_id) {
            gorunmeyeni_birak(&oda).await;
        }
    }
}

/// The connection is back: what waits goes out now, not when the pause after its last failed try ends (that can take a minute).
/// Bağlantı geldi: bekleyenler, son başarısız denemenin arası dolunca değil (bir dakikayı bulabilir) şimdi gider.
pub async fn baglandi(client: &Client) {
    client.send_queue().set_enabled(true).await;
}

/// Removes a message that was not sent (or stops one that is being sent) and lets the ones behind it go.
/// Gönderilmemiş mesajı kaldırır (ya da gönderilmekte olanı durdurur) ve arkasındakilerin önünü açar.
pub async fn vazgec(client: &Client, zaman: &Arc<Timeline>, oda_id: &str, oge_id: &str) -> Sonuc<()> {
    let oda = client.get_room(&RoomId::parse(oda_id)?).ok_or(Hata::OdaBulunamadi)?;
    let tutamac = zaman
        .items()
        .await
        .iter()
        .find(|o| o.unique_id().0 == oge_id)
        .and_then(|o| o.as_event().and_then(|e| e.local_echo_send_handle()));
    let sonuc = match tutamac {
        Some(t) => t.abort().await.map_err(|e| Hata::Diger(e.to_string())),
        // Already sent or already gone. · Çoktan gönderilmiş ya da gitmiş.
        None => Ok(false),
    };
    // Also when it failed: the rest must not stay locked. · Başarısız olsa da: gerisi kilitli kalmamalı.
    oda.send_queue().set_enabled(true);
    if !sonuc? {
        warn!("gönderim iptal edilemedi: mesaj artık kuyrukta değil");
    }
    Ok(())
}

/// Server's upload limit against a file about to be queued. A server that does not tell lets it through.
/// Kuyruğa girecek dosyayı sunucunun yükleme sınırıyla karşılaştırır. Sınırını söylemeyen sunucuda geçer.
pub async fn boyut_denetle(client: &Client, boyut: u64) -> Sonuc<()> {
    match tokio::time::timeout(Duration::from_secs(8), client.load_or_fetch_max_upload_size()).await {
        Ok(Ok(sinir)) if boyut > u64::from(sinir) => Err(Hata::DosyaBuyuk(u64::from(sinir) / 1_048_576)),
        _ => Ok(()),
    }
}
