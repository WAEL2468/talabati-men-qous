// driver-tracker.js
import { supabase } from "./supabaseClient"; // تأكد إن الاسم مطابق لملفك
import { startTracking, stopTracking } from "./driver-tracker";س
let watchId = null;
let wakeLock = null;
let lastSentTime = 0;

// منع شاشة موبايل المندوب من الإطفاء أثناء التوصيل (حتى لا يقف الـ GPS)
async function keepScreenAwake() {
  try {
    if ("wakeLock" in navigator) {
      wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch (err) {
    console.warn("لم يتم تفعيل منع قفل الشاشة:", err.message);
  }
}

function releaseScreenAwake() {
  if (wakeLock) {
    wakeLock.release().catch(() => {});
    wakeLock = null;
  }
}

export async function startTracking(orderId) {
  if (!navigator.geolocation) {
    alert("المتصفح لا يدعم تحديد الموقع (GPS)");
    return;
  }

  // لو فيه تتبع شغال قبل كده نقفله الأول عشان ميتكررش
  if (watchId !== null) {
    stopTracking();
  }

  await keepScreenAwake();

  watchId = navigator.geolocation.watchPosition(
    async (position) => {
      const now = Date.now();
      // إرسال الإحداثيات كل 5 ثواني على الأقل لتوفير باقة المندوب والحد المجاني لـ Supabase
      if (now - lastSentTime < 5000) return;
      lastSentTime = now;

      const { latitude, longitude } = position.coords;

      const { error } = await supabase
        .from("orders")
        .update({
          status: "on_the_way",
          driver_lat: latitude,
          driver_lng: longitude,
          driver_updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);

      if (error) {
        console.error("خطأ في تحديث موقع المندوب:", error.message);
      }
    },
    (error) => {
      if (error.code === error.PERMISSION_DENIED) {
        alert("يرجى السماح بصلاحية الموقع (GPS) للمتصفح حتى يتمكن العميل من تتبع الطلب.");
      } else if (error.code === error.POSITION_UNAVAILABLE) {
        alert("تعذر تحديد الموقع، تأكد من تفعيل الـ GPS في الهاتف.");
      } else if (error.code === error.TIMEOUT) {
        console.warn("انتهى وقت محاولة تحديد الموقع، جاري المحاولة مرة أخرى...");
      }
    },
    {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    }
  );
}

export function stopTracking() {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
  releaseScreenAwake();
}
window.startTracking = startTracking;
window.stopTracking = stopTracking;