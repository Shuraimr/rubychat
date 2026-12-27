//! One error type for the whole backend. It is serialized to the UI as `{ "tur": "...", "mesaj": "..." }`
//! so the Svelte side can pick a Turkish message from `tur` and still show `mesaj` (technical detail) when useful.
//! Bütün arka uç için tek hata türü. Arayüze `{ "tur": "...", "mesaj": "..." }` olarak gider;
//! Svelte tarafı `tur`a göre Türkçe metin seçer, gerekirse `mesaj`ı (teknik ayrıntı) da gösterir.

use serde::{ser::SerializeStruct, Serialize, Serializer};

use crate::dil::sec;

#[derive(Debug, thiserror::Error)]
pub enum Hata {
    #[error("{on}: {0}", on = sec("ağ hatası", "network error"))]
    Ag(String),
    /// The password / login itself was refused. A missing permission is `Yetki`: the UI must not say "wrong password" for a pin
    /// that the room does not allow. · Şifrenin / girişin kendisi reddedildi. Eksik izin `Yetki`dir: odanın izin vermediği bir
    /// sabitleme için arayüz "şifre hatalı" dememeli.
    #[error("{on}: {0}", on = sec("giriş reddedildi", "sign-in refused"))]
    Giris(String),
    /// The server says we may not do this (M_FORBIDDEN) · Sunucu buna iznimiz olmadığını söylüyor (M_FORBIDDEN)
    #[error("{on}: {0}", on = sec("izin yok", "not allowed"))]
    Yetki(String),
    /// Too many requests (M_LIMIT_EXCEEDED) · Çok sık istek (M_LIMIT_EXCEEDED)
    #[error("{on}: {0}", on = sec("çok sık istek", "too many requests"))]
    CokSik(String),
    /// The room address belongs to another room (M_ROOM_IN_USE) · Oda adresi başka bir odanın (M_ROOM_IN_USE)
    #[error("{on}: {0}", on = sec("adres alınmış", "address already in use"))]
    AdresDolu(String),
    /// The server lets nobody list rooms in its directory (matrix.org since 2024); carries the server's name. The person has every right in
    /// the room, so "you have no permission" would be wrong. · Sunucu dizinine kimsenin oda eklemesine izin vermiyor (matrix.org 2024'ten
    /// beri); sunucunun adını taşır. Kişinin odada her yetkisi var, "yetkin yok" yanlış olurdu.
    #[error("{0}")]
    DizinKapali(String),
    /// The invitation was withdrawn, or answered elsewhere · Davet geri çekilmiş ya da başka yerde yanıtlanmış
    #[error("{}", sec("davet artık geçerli değil", "the invitation is no longer valid"))]
    DavetBitti,
    /// The person is signed in on this device already; carries the place of that account, the UI turns to it.
    /// Kişi bu cihazda zaten girişli; o hesabın yerini taşır, arayüz ona döner.
    #[error("{0}")]
    HesapVar(String),
    #[error("{on}: {0}", on = sec("sunucu bulunamadı", "server not found"))]
    SunucuBulunamadi(String),
    #[error("{}", sec("kayıtlı oturum yok", "no saved session"))]
    OturumYok,
    #[error("{}", sec("oda bulunamadı", "room not found"))]
    OdaBulunamadi,
    #[error("{}", sec("bu oda türü sohbet olarak açılamaz", "this kind of room cannot be opened as a chat"))]
    OdaTuru,
    #[error("{on}: {0}", on = sec("depolama hatası", "storage error"))]
    Depolama(String),
    #[error("{on}: {0}", on = sec("matrix hatası", "matrix error"))]
    Matrix(String),
    #[error("{on}: {0}", on = sec("şifreleme hatası", "encryption error"))]
    Sifreleme(String),
    /// Over the server's upload limit (in MB) · Sunucunun yükleme sınırının (MB) üstünde
    #[error("{0}")]
    DosyaBuyuk(u64),
    #[error("{0}")]
    Diger(String),
}

impl Hata {
    /// The stable machine-readable kind (matches `Hata["tur"]` in tipler.ts).
    /// Makine tarafından okunan kararlı tür (tipler.ts'teki `Hata["tur"]` ile aynı).
    fn tur(&self) -> &'static str {
        match self {
            Hata::Ag(_) => "ag",
            Hata::Giris(_) => "giris",
            Hata::Yetki(_) => "yetki",
            Hata::CokSik(_) => "cok_sik",
            Hata::AdresDolu(_) => "adres_dolu",
            Hata::DizinKapali(_) => "dizin_kapali",
            Hata::DavetBitti => "davet_bitti",
            Hata::HesapVar(_) => "hesap_var",
            Hata::SunucuBulunamadi(_) => "sunucu_bulunamadi",
            Hata::OturumYok => "oturum_yok",
            Hata::OdaBulunamadi => "oda_bulunamadi",
            Hata::OdaTuru => "oda_turu",
            Hata::Depolama(_) => "depolama",
            Hata::Matrix(_) => "matrix",
            Hata::Sifreleme(_) => "sifreleme",
            Hata::DosyaBuyuk(_) => "dosya_buyuk",
            Hata::Diger(_) => "diger",
        }
    }
}

impl Serialize for Hata {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        let mut st = s.serialize_struct("Hata", 2)?;
        st.serialize_field("tur", self.tur())?;
        st.serialize_field("mesaj", &self.to_string())?;
        st.end()
    }
}

pub type Sonuc<T> = Result<T, Hata>;

/// One rule for every Matrix error, whichever wrapper it came in: the UI picks its text (and whether to offer "retry") from the kind.
/// Hangi sarmalayıcıyla gelirse gelsin her Matrix hatası için tek kural: arayüz metnini (ve "yeniden dene" sunup sunmayacağını) türden seçer.
fn siniflandir(tur: Option<&matrix_sdk::ruma::api::error::ErrorKind>, ag: bool, metin: String) -> Hata {
    use matrix_sdk::ruma::api::error::ErrorKind;
    match tur {
        Some(ErrorKind::Forbidden) => Hata::Yetki(metin),
        Some(ErrorKind::UnknownToken { .. }) => Hata::OturumYok,
        Some(ErrorKind::LimitExceeded { .. }) => Hata::CokSik(metin),
        Some(ErrorKind::RoomInUse) => Hata::AdresDolu(metin),
        _ if ag => Hata::Ag(metin),
        _ => Hata::Matrix(metin),
    }
}

/// True when the request never got a Matrix answer (offline, DNS, TLS, timeout). · İstek hiç Matrix yanıtı almadıysa true (çevrimdışı, DNS, TLS, zaman aşımı).
fn ag_hatasi_mi(e: &matrix_sdk::HttpError) -> bool {
    match e {
        matrix_sdk::HttpError::Reqwest(_) => true,
        matrix_sdk::HttpError::Cached(ic) => ag_hatasi_mi(ic),
        _ => false,
    }
}

fn sdk_hatasi(e: &matrix_sdk::Error) -> Hata {
    let ag = match e {
        matrix_sdk::Error::Http(ic) => ag_hatasi_mi(ic),
        matrix_sdk::Error::Timeout => true,
        _ => false,
    };
    siniflandir(e.client_api_error_kind(), ag, e.to_string())
}

/// A refusal (403) while a room was to be listed is the server's rule for its directory; any other error stays what it is. Synapse answers
/// "Not allowed to publish room" with M_UNKNOWN, so the status decides, not the error code.
/// Oda listelenirken gelen ret (403) sunucunun dizin kuralıdır; başka her hata neyse o kalır. Synapse "Not allowed to publish room" yanıtını
/// M_UNKNOWN ile verir; bu yüzden hata kodu değil durum kodu belirler.
pub fn dizin_hatasi(client: &matrix_sdk::Client, e: matrix_sdk::Error) -> Hata {
    if e.as_client_api_error().is_some_and(|h| h.status_code.as_u16() == 403) {
        return Hata::DizinKapali(client.user_id().map(|k| k.server_name().to_string()).unwrap_or_default());
    }
    e.into()
}

impl From<matrix_sdk::Error> for Hata {
    fn from(e: matrix_sdk::Error) -> Self {
        sdk_hatasi(&e)
    }
}

impl From<matrix_sdk::HttpError> for Hata {
    fn from(e: matrix_sdk::HttpError) -> Self {
        siniflandir(e.client_api_error_kind(), ag_hatasi_mi(&e), e.to_string())
    }
}

impl From<matrix_sdk::ClientBuildError> for Hata {
    fn from(e: matrix_sdk::ClientBuildError) -> Self {
        match e {
            matrix_sdk::ClientBuildError::Http(_) | matrix_sdk::ClientBuildError::AutoDiscovery(_) => {
                // Debug (not Display) keeps the whole cause chain (DNS / TLS / HTTP status). · Display değil Debug: tüm sebep zinciri (DNS / TLS / HTTP durumu) kalır.
                Hata::SunucuBulunamadi(format!("{e:?}"))
            }
            other => Hata::Diger(other.to_string()),
        }
    }
}

impl From<matrix_sdk_ui::timeline::Error> for Hata {
    fn from(e: matrix_sdk_ui::timeline::Error) -> Self {
        use matrix_sdk::{event_cache::EventCacheError, paginators::PaginatorError};
        use matrix_sdk_ui::timeline::{Error, PaginationError};
        // Loading messages wraps the real reason (offline, no permission) two or three layers deep. · Mesaj yükleme, asıl sebebi (çevrimdışı, yetki yok) iki üç kat sarar.
        match &e {
            Error::Sdk(ic) => sdk_hatasi(ic),
            Error::EventCacheError(EventCacheError::PaginationError(ic))
            | Error::EventCacheError(EventCacheError::InitialPaginationError(PaginatorError::SdkError(ic)))
            | Error::PaginationError(PaginationError::Pagination(PaginatorError::SdkError(ic)))
            | Error::PaginationError(PaginationError::EventCache(EventCacheError::PaginationError(ic))) => sdk_hatasi(ic),
            _ => Hata::Matrix(e.to_string()),
        }
    }
}

impl From<matrix_sdk_ui::sync_service::Error> for Hata {
    fn from(e: matrix_sdk_ui::sync_service::Error) -> Self {
        Hata::Matrix(e.to_string())
    }
}

impl From<std::io::Error> for Hata {
    fn from(e: std::io::Error) -> Self {
        Hata::Depolama(e.to_string())
    }
}

impl From<serde_json::Error> for Hata {
    fn from(e: serde_json::Error) -> Self {
        Hata::Depolama(e.to_string())
    }
}

impl From<matrix_sdk::IdParseError> for Hata {
    fn from(e: matrix_sdk::IdParseError) -> Self {
        Hata::Diger(e.to_string())
    }
}

impl From<tauri::Error> for Hata {
    fn from(e: tauri::Error) -> Self {
        Hata::Depolama(e.to_string())
    }
}
