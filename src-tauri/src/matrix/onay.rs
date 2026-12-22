//! "Confirm with your password" (user-interactive auth, UIA) for the actions a server guards: signing a device out, changing the
//! password, closing the account, resetting cross-signing. The first request is sent bare; the server's answer says what it wants, and
//! the password goes with the second one. It is used once and never kept.
//! Sunucunun koruduğu işlemler (cihaz kapatma, şifre değiştirme, hesap kapatma, çapraz imza sıfırlama) için "şifrenle onayla" (UIA).
//! İlk istek yalın gider; sunucunun yanıtı ne istediğini söyler, şifre ikincisiyle yollanır. Bir kez kullanılır, saklanmaz.

use matrix_sdk::ruma::api::client::uiaa::{AuthData, AuthType, MatrixUserIdentifier, Password, UiaaInfo, UserIdentifier};

use crate::{dil::sec, hata::Hata};

/// The server takes a password for this. Otherwise only a browser can confirm it. · Sunucu bunun için şifre kabul ediyor. Yoksa onay yalnızca tarayıcıda verilebilir.
pub fn parola_kabul(bilgi: &UiaaInfo) -> bool {
    bilgi.flows.iter().any(|f| f.stages.contains(&AuthType::Password))
}

pub fn parola_yaniti(kullanici: &str, parola: String, bilgi: &UiaaInfo) -> AuthData {
    let mut p = Password::new(UserIdentifier::Matrix(MatrixUserIdentifier::new(kullanici.to_owned())), parola);
    p.session = bilgi.session.clone();
    AuthData::Password(p)
}

pub fn parola_yetmiyor() -> Hata {
    Hata::Diger(
        sec(
            "sunucu bunu yalnızca şifreyle onaylatmıyor; hesap sayfandan tarayıcıda yap",
            "the server does not accept just a password for this; do it in the browser on your account page",
        )
        .into(),
    )
}

/// The server answered the password with yet another question. That is a wrong password only if it says so: with the password step
/// ticked off it wants one more step (e-mail, terms), and "wrong password" would send people in circles.
/// Sunucu şifreye yeni bir soruyla yanıt verdi. Bu ancak sunucu öyle diyorsa yanlış şifredir: şifre adımı geçilmişse bir adım daha
/// (e-posta, koşullar) istiyordur ve "şifre yanlış" demek insanı boşuna döndürür.
pub fn parola_sonrasi(bilgi: &UiaaInfo) -> Hata {
    if bilgi.auth_error.is_none() && bilgi.completed.contains(&AuthType::Password) {
        parola_yetmiyor()
    } else {
        Hata::Giris(sec("şifre kabul edilmedi", "the password was not accepted").into())
    }
}

#[cfg(test)]
mod testler {
    use super::*;

    fn bilgi(json: serde_json::Value) -> UiaaInfo {
        serde_json::from_str(&json.to_string()).unwrap()
    }

    #[test]
    fn yanlis_sifre_ile_ek_adim_ayrilir() {
        let yanlis = bilgi(serde_json::json!({
            "flows": [{ "stages": ["m.login.password"] }], "completed": [], "params": {}, "session": "s",
            "errcode": "M_FORBIDDEN", "error": "Invalid password"
        }));
        assert!(parola_kabul(&yanlis));
        assert!(matches!(parola_sonrasi(&yanlis), Hata::Giris(_)));
        let ek_adim = bilgi(serde_json::json!({
            "flows": [{ "stages": ["m.login.password", "m.login.email.identity"] }], "completed": ["m.login.password"], "params": {}, "session": "s"
        }));
        assert!(matches!(parola_sonrasi(&ek_adim), Hata::Diger(_)));
    }
}
