package dev.rubyyard.rubychat

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.FrameDropEffect
import androidx.media3.effect.Presentation
import androidx.media3.transformer.AudioEncoderSettings
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import java.io.File
import java.nio.ByteBuffer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Video compression and metadata-free remuxing for the Rust side (called via JNI from src-tauri/src/android_jni.rs).
 * Uses androidx Media3 Transformer (hardware MediaCodec) for H.264 + AAC transcoding (resolution scaling, FPS cap,
 * mono 64k / stereo 96k AAC, trim, mute) and Android MediaExtractor/MediaMuxer for fast lossless remuxing without location/date tags.
 * The Rust caller follows with `mp4_temizle::yerinde_temizle` to guarantee zero metadata boxes and `+faststart` (`moov` before `mdat`).
 *
 * Rust tarafı için video sıkıştırma ve üstverisiz yeniden paketleme (JNI ile src-tauri/src/android_jni.rs'den çağrılır).
 * H.264 + AAC dönüşümü için androidx Media3 Transformer (donanım MediaCodec: boyutlandırma, kare hızı sınırı, mono 64k / stereo 96k AAC,
 * kesme, sessize alma), kayıpsız remux için Android MediaExtractor/MediaMuxer (konum/tarih etiketi yazmadan) kullanır.
 * Rust çağıranı ardından `mp4_temizle::yerinde_temizle` ile üstveri kutularını siler ve `+faststart` (`moov` başta) garantiler.
 *
 * Static (`@JvmStatic`): JNI finds these by name + signature; keep in sync with android_jni.rs.
 * Static (`@JvmStatic`): JNI bunları ad + imzayla bulur; android_jni.rs ile uyumlu tut.
 */
@OptIn(UnstableApi::class)
object VideoSikistir {
  private val ana = Handler(Looper.getMainLooper())

  @Volatile private var yuzde = 0
  @Volatile private var iptalEdildi = false
  @Volatile private var aktif: Transformer? = null
  @Volatile private var bekle: CountDownLatch? = null
  @Volatile private var sonuc: String? = null

  @JvmStatic
  fun ilerleme(): Int = yuzde

  /** Cancels a running transcode or remux. Releases the waiting Rust thread immediately. */
  /** Süren dönüşümü ya da remux işlemini iptal eder. Bekleyen Rust iş parçacığını hemen serbest bırakır. */
  @JvmStatic
  fun iptal() {
    iptalEdildi = true
    ana.post {
      aktif?.cancel()
      aktif = null
      sonuc = "hata;iptal edildi"
      bekle?.countDown()
    }
  }

  @JvmStatic
  fun calistir(
    ctx: Context,
    girdi: String,
    cikti: String,
    hedefYukseklik: Int,
    bitrate: Int,
    baslaMs: Long,
    bitisMs: Long,
    sessiz: Boolean,
  ): String {
    return akilliCalistir(ctx, girdi, cikti, hedefYukseklik, bitrate, 30, baslaMs, bitisMs, sessiz, false)
  }

  @JvmStatic
  fun akilliCalistir(
    ctx: Context,
    girdi: String,
    cikti: String,
    hedefYukseklik: Int,
    bitrate: Int,
    maksFps: Int,
    baslaMs: Long,
    bitisMs: Long,
    sessiz: Boolean,
    yalnizRemux: Boolean,
  ): String {
    iptalEdildi = false
    yuzde = 0
    File(cikti).delete()

    if (yalnizRemux) {
      val remuxSonuc = remuxYap(girdi, cikti, baslaMs, bitisMs, sessiz)
      if (remuxSonuc != null) return remuxSonuc
      if (iptalEdildi) return "hata;iptal edildi"
      // Incompatible track layout for MP4 MediaMuxer: fall through to Media3 Transformer transcode.
      // MP4 MediaMuxer için uyumsuz akış düzeni: Media3 Transformer ile yeniden kodlamaya düş.
      File(cikti).delete()
    }

    val kilit = CountDownLatch(1)
    bekle = kilit
    sonuc = null
    yuzde = 0
    val uygulama = ctx.applicationContext
    val bilgi = kaynakBilgisi(girdi)
    // Mono audio uses 64 kbps AAC; stereo/multi-channel uses 96 kbps AAC.
    // Mono ses 64 kbps AAC, stereo/çok kanallı ses 96 kbps AAC kullanır.
    val sesBitrate = if (bilgi.sesKanali == 1) 64_000 else 96_000

    ana.post {
      try {
        File(cikti).delete()

        val klip = MediaItem.ClippingConfiguration.Builder().setStartPositionMs(baslaMs)
        if (bitisMs > 0) klip.setEndPositionMs(bitisMs)
        val oge = MediaItem.Builder()
          .setUri(Uri.fromFile(File(girdi)))
          .setClippingConfiguration(klip.build())
          .build()

        // Shrink by the SHORT edge and never enlarge; cap frame rate only when source exceeds maksFps.
        // KISA kenara göre küçült ve asla büyütme; kare hızını yalnızca kaynak maksFps'yi aşıyorsa sınırla.
        val efektler = ArrayList<Effect>()
        if (hedefYukseklik > 0 && bilgi.genislik > 0 && bilgi.yukseklik > 0) {
          val kisa = minOf(bilgi.genislik, bilgi.yukseklik)
          if (kisa > hedefYukseklik) {
            val oran = hedefYukseklik.toDouble() / kisa
            efektler.add(
              Presentation.createForWidthAndHeight(
                cift((bilgi.genislik * oran).toInt()),
                cift((bilgi.yukseklik * oran).toInt()),
                Presentation.LAYOUT_SCALE_TO_FIT,
              ),
            )
          }
        }
        if (maksFps > 0 && bilgi.fps > maksFps + 1f) {
          efektler.add(FrameDropEffect.createDefaultFrameDropEffect(maksFps.toFloat()))
        }

        val duzenlenen = EditedMediaItem.Builder(oge)
          .setRemoveAudio(sessiz)
          .setEffects(Effects(emptyList<AudioProcessor>(), efektler))
          .build()

        val kodlayici = DefaultEncoderFactory.Builder(uygulama)
          .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(if (bitrate > 0) bitrate else 2_500_000).build())
          .setRequestedAudioEncoderSettings(AudioEncoderSettings.Builder().setBitrate(sesBitrate).build())
          .build()

        val donusturucu = Transformer.Builder(uygulama)
          .setVideoMimeType(MimeTypes.VIDEO_H264)
          .setAudioMimeType(MimeTypes.AUDIO_AAC)
          .setEncoderFactory(kodlayici)
          .addListener(
            object : Transformer.Listener {
              override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                aktif = null
                yuzde = 100
                sonuc = olc(cikti)
                kilit.countDown()
              }

              override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
                aktif = null
                sonuc = "hata;" + (exportException.errorCodeName ?: "bilinmeyen")
                kilit.countDown()
              }
            },
          )
          .build()
        aktif = donusturucu
        donusturucu.start(duzenlenen, cikti)
        izle(donusturucu)
      } catch (e: Exception) {
        sonuc = "hata;" + (e.message ?: e.javaClass.simpleName)
        kilit.countDown()
      }
    }

    // Generous limit: a long clip on a slow phone can take minutes. · Cömert sınır: yavaş telefonda uzun klip dakikalar sürebilir.
    val bitti = kilit.await(40, TimeUnit.MINUTES)
    return if (bitti) (sonuc ?: "hata;sonuç yok") else "hata;zaman aşımı"
  }

  /**
   * Lossless remux using Android's MediaExtractor + MediaMuxer: copies compressed video/audio samples without re-encoding
   * and omits location / capture metadata. Returns null if the track format cannot be muxed into MP4 so the caller may transcode.
   * Android MediaExtractor + MediaMuxer ile kayıpsız remux: sıkıştırılmış video/ses örneklerini yeniden kodlamadan kopyalar,
   * konum ve çekim üstverilerini yazmaz. Akış MP4'e paketlenemezse null döner; çağıran yeniden kodlamaya geçebilir.
   */
  private fun remuxYap(girdi: String, cikti: String, baslaMs: Long, bitisMs: Long, sessiz: Boolean): String? {
    val ayirici = MediaExtractor()
    var paketleyici: MediaMuxer? = null
    try {
      ayirici.setDataSource(girdi)
      val harita = HashMap<Int, Int>()
      var sureUs = 0L
      var maksBoyut = 512 * 1024
      paketleyici = MediaMuxer(cikti, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)

      for (i in 0 until ayirici.trackCount) {
        val bicim = ayirici.getTrackFormat(i)
        val mime = bicim.getString(MediaFormat.KEY_MIME) ?: continue
        val videoMu = mime.startsWith("video/")
        val sesMi = mime.startsWith("audio/")
        if (!videoMu && (!sesMi || sessiz)) continue
        val hedefIz = paketleyici.addTrack(bicim)
        ayirici.selectTrack(i)
        harita[i] = hedefIz
        if (bicim.containsKey(MediaFormat.KEY_DURATION)) {
          sureUs = maxOf(sureUs, bicim.getLong(MediaFormat.KEY_DURATION))
        }
        if (bicim.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
          maksBoyut = maxOf(maksBoyut, bicim.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
        }
      }
      if (harita.isEmpty()) return null

      // Keep rotation display hint, deliberately never call setLocation(). · Yönlendirme ipucunu koru, setLocation() asla çağrılmaz.
      val donus = kaynakDonusu(girdi)
      if (donus != 0) paketleyici.setOrientationHint(donus)
      paketleyici.start()

      val basUs = maxOf(0L, baslaMs * 1000L)
      val sonUs = if (bitisMs > 0) bitisMs * 1000L else Long.MAX_VALUE
      val hedefSureUs = maxOf(1L, (if (bitisMs > 0) sonUs else sureUs) - basUs)
      if (basUs > 0) ayirici.seekTo(basUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)

      val tampon = ByteBuffer.allocate(maksBoyut.coerceAtLeast(256 * 1024))
      val bilgi = MediaCodec.BufferInfo()
      while (true) {
        if (iptalEdildi) {
          File(cikti).delete()
          return "hata;iptal edildi"
        }
        val kaynakIz = ayirici.sampleTrackIndex
        if (kaynakIz < 0) break
        val zamanUs = ayirici.sampleTime
        if (zamanUs > sonUs) break
        val hedefIz = harita[kaynakIz]
        if (hedefIz != null) {
          val okunan = ayirici.readSampleData(tampon, 0)
          if (okunan < 0) break
          bilgi.offset = 0
          bilgi.size = okunan
          bilgi.presentationTimeUs = maxOf(0L, zamanUs - basUs)
          bilgi.flags = ayirici.sampleFlags
          paketleyici.writeSampleData(hedefIz, tampon, bilgi)
          yuzde = (((zamanUs - basUs).coerceAtLeast(0L) * 100L) / hedefSureUs).toInt().coerceIn(0, 99)
        }
        ayirici.advance()
      }
      paketleyici.stop()
      yuzde = 100
      return olc(cikti)
    } catch (_: Exception) {
      return null
    } finally {
      try { paketleyici?.release() } catch (_: Exception) {}
      try { ayirici.release() } catch (_: Exception) {}
    }
  }

  /** Polls Transformer's progress on the main thread (the only thread allowed to ask). · Transformer ilerlemesini ana iş parçacığında sorgular (sormaya izinli tek iş parçacığı). */
  private fun izle(t: Transformer) {
    val tutucu = ProgressHolder()
    if (t.getProgress(tutucu) == Transformer.PROGRESS_STATE_AVAILABLE) yuzde = tutucu.progress
    ana.postDelayed({ if (aktif === t) izle(t) }, 300)
  }

  private fun cift(n: Int): Int = if (n % 2 == 0) maxOf(n, 2) else maxOf(n - 1, 2)

  private data class KaynakBilgi(val genislik: Int, val yukseklik: Int, val fps: Float, val sesKanali: Int)

  private fun kaynakDonusu(yol: String): Int {
    val r = MediaMetadataRetriever()
    return try {
      r.setDataSource(yol)
      r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
    } catch (_: Exception) {
      0
    } finally {
      r.release()
    }
  }

  /** Reads displayed dimensions, source frame rate and audio channel count. · Görüntülenen boyutları, kare hızını ve ses kanalı sayısını okur. */
  private fun kaynakBilgisi(yol: String): KaynakBilgi {
    val b = kaynakBoyutu(yol)
    var fps = 30f
    var kanallar = 2
    val ayirici = MediaExtractor()
    try {
      ayirici.setDataSource(yol)
      for (i in 0 until ayirici.trackCount) {
        val f = ayirici.getTrackFormat(i)
        val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
        if (mime.startsWith("video/") && f.containsKey(MediaFormat.KEY_FRAME_RATE)) {
          fps = try {
            f.getFloat(MediaFormat.KEY_FRAME_RATE)
          } catch (_: Exception) {
            f.getInteger(MediaFormat.KEY_FRAME_RATE).toFloat()
          }
        } else if (mime.startsWith("audio/") && f.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
          kanallar = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        }
      }
    } catch (_: Exception) {
      // Keep safe defaults. · Güvenli varsayılanları koru.
    } finally {
      try { ayirici.release() } catch (_: Exception) {}
    }
    return KaynakBilgi(b?.first ?: 0, b?.second ?: 0, fps, kanallar)
  }

  /** Displayed (rotation-corrected) width and height of a video file, or null if unreadable. · Video dosyasının görüntülenen (dönüşü düzeltilmiş) genişlik ve yüksekliği; okunamazsa null. */
  private fun kaynakBoyutu(yol: String): Pair<Int, Int>? {
    val r = MediaMetadataRetriever()
    try {
      r.setDataSource(yol)
      val g = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: return null
      val y = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: return null
      val d = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
      return if (d == 90 || d == 270) Pair(y, g) else Pair(g, y)
    } catch (e: Exception) {
      return null
    } finally {
      r.release()
    }
  }

  private fun olc(yol: String): String {
    val b = kaynakBoyutu(yol) ?: return "hata;çıktı okunamadı"
    val r = MediaMetadataRetriever()
    var sure = 0L
    try {
      r.setDataSource(yol)
      sure = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
    } catch (e: Exception) {
      // The duration is optional. · Süre isteğe bağlı.
    } finally {
      r.release()
    }
    return "ok;${b.first};${b.second};$sure"
  }
}
