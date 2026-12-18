/**
 * Firebase Web SDK 初期化（プロジェクト: aquagallery / アプリ: kuji）
 * オフラインやコンテンツブロッカー環境でもアプリ本体に影響しないよう安全に初期化します。
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAnalytics, isSupported } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyBFGzLNF-NOWt-wcYUICD219NK9V0Kg6qM',
  authDomain: 'aquagallery.firebaseapp.com',
  projectId: 'aquagallery',
  storageBucket: 'aquagallery.firebasestorage.app',
  messagingSenderId: '842251398931',
  appId: '1:842251398931:web:663fdb2233643a5f8074e6',
  measurementId: 'G-RPKHWB0GZR',
};

export const firebaseApp = initializeApp(firebaseConfig);

export let analytics = null;

isSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(firebaseApp);
    }
  })
  .catch(() => {
    // 計測がブロックされた環境では静かにスキップ
  });
