//! Unsent composer text. It is kept per room in the SDK's encrypted state store, so it survives a restart: Android ends hidden apps
//! whenever it likes, and a half-written message was gone with it.
//! (The store's free key/value area is NOT encrypted, only its keys are hashed; drafts must not go there.)
//! Gönderilmemiş yazı. Oda başına SDK'nın şifreli durum deposunda tutulur, yeniden başlatmada kalır: Android gizli uygulamaları
//! dilediğinde kapatır, yarım kalan mesaj da onunla giderdi.
//! (Deponun serbest anahtar/değer alanı şifreli DEĞİLDİR, yalnızca anahtarları karıştırılır; taslaklar oraya yazılmamalı.)

use std::collections::HashMap;

use futures_util::StreamExt;
use matrix_sdk::{ruma::RoomId, ComposerDraft, ComposerDraftType};
use tauri::State;

use crate::{
    durum::AppState,
    hata::{Hata, Sonuc},
    tipler::Taslak,
};

/// Every draft of this account, by room id. · Bu hesabın bütün taslakları, oda kimliğiyle.
#[tauri::command]
pub async fn taslaklari_al(durum: State<'_, AppState>) -> Sonuc<HashMap<String, Taslak>> {
    let client = durum.client().await?;
    let okunan: Vec<Option<(String, Taslak)>> = futures_util::stream::iter(client.joined_rooms())
        .map(|oda| async move {
            let t = oda.load_composer_draft(None).await.ok().flatten()?;
            let bahisler = t.html_text.and_then(|b| serde_json::from_str(&b).ok()).unwrap_or_default();
            Some((oda.room_id().to_string(), Taslak { metin: t.plain_text, bahisler }))
        })
        .buffer_unordered(8)
        .collect()
        .await;
    Ok(okunan.into_iter().flatten().collect())
}

/// Saves one room's draft; an empty text removes it. `kullanici_id` is the account the text was typed in: a write that arrives late,
/// during an account switch, must not land in the next account's store.
/// Bir odanın taslağını saklar; boş yazı onu siler. `kullanici_id` yazının yazıldığı hesaptır: hesap değişirken geç gelen bir kayıt
/// sonraki hesabın deposuna düşmemeli.
#[tauri::command]
pub async fn taslak_yaz(durum: State<'_, AppState>, kullanici_id: String, oda_id: String, taslak: Taslak) -> Sonuc<()> {
    let client = durum.client().await?;
    if client.user_id().is_none_or(|ben| ben.as_str() != kullanici_id) {
        return Ok(());
    }
    let oda = client.get_room(&RoomId::parse(&oda_id)?).ok_or(Hata::OdaBulunamadi)?;
    if taslak.metin.trim().is_empty() {
        oda.clear_composer_draft(None).await?;
        return Ok(());
    }
    // The SDK has no field for mentions; ours travel as JSON in the one it keeps for formatted text, which nothing else reads.
    // SDK'da bahsetmeler için alan yok; bizimkiler, biçimli metin için ayırdığı ve başka kimsenin okumadığı alanda JSON olarak durur.
    let bahisler = if taslak.bahisler.is_empty() { None } else { Some(serde_json::to_string(&taslak.bahisler)?) };
    let kayit = ComposerDraft {
        plain_text: taslak.metin,
        html_text: bahisler,
        draft_type: ComposerDraftType::NewMessage,
        attachments: Vec::new(),
    };
    oda.save_composer_draft(kayit, None).await?;
    Ok(())
}
