// customer-map.js
import { supabase } from "./supabaseClient";
import { listenToDriver, stopListening } from "./customer-map";
let map = null;
let driverMarker = null;
let currentChannel = null;

// أيقونة المندوب
const driverIcon = L.icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/2972/2972185.png",
  iconSize: [40, 40],
  iconAnchor: [20, 40],
});

// دالة تجهيز الخريطة (بتشتغل فقط لما عنصر الخريطة يكون موجود)
function initMap(lat = 25.9154, lng = 32.7611) {
  const mapElement = document.getElementById("map");
  if (!mapElement) {
    console.error("عنصر الخريطة <div id='map'></div> غير موجود في الصفحة");
    return false;
  }

  // لو الخريطة متجهزة بالفعل، متعملهاش تاني
  if (map) return true;

  map = L.map("map").setView([lat, lng], 14);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap",
  }).addTo(map);

  return true;
}

// دالة تحريك أو إنشاء علامة المندوب
function updateDriverMarker(lat, lng) {
  if (!lat || !lng || !map) return;

  if (!driverMarker) {
    driverMarker = L.marker([lat, lng], { icon: driverIcon }).addTo(map);
    map.setView([lat, lng], 15);
  } else {
    driverMarker.setLatLng([lat, lng]);
    map.panTo([lat, lng]);
  }
}

// الدالة الرئيسية لتتبع الأوردر
export async function listenToDriver(orderId) {
  // 1. نجهز الخريطة الأول
  if (!initMap()) return null;

  // 2. نجيب آخر موقع متسجل للمندوب فوراً أول ما العميل يفتح الصفحة
  const { data: order, error } = await supabase
    .from("orders")
    .select("driver_lat, driver_lng")
    .eq("id", orderId)
    .single();

  if (!error && order?.driver_lat && order?.driver_lng) {
    updateDriverMarker(order.driver_lat, order.driver_lng);
  }

  // 3. لو فيه اشتراك قديم نقفله الأول عشان ميتكررش
  if (currentChannel) {
    supabase.removeChannel(currentChannel);
  }

  // 4. نسمع أي تحديث جديد من Supabase لايف
  currentChannel = supabase
    .channel(`order-track-${orderId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "orders",
        filter: `id=eq.${orderId}`,
      },
      (payload) => {
        const { driver_lat, driver_lng } = payload.new;
        updateDriverMarker(driver_lat, driver_lng);
      }
    )
    .subscribe();

  return currentChannel;
}

// دالة إيقاف التتبع لما العميل يقفل صفحة الأوردر
export function stopListening() {
  if (currentChannel) {
    supabase.removeChannel(currentChannel);
    currentChannel = null;
  }
}
window.listenToDriver = listenToDriver;
window.stopListening = stopListening;