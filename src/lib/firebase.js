import { getApps, initializeApp } from 'firebase/app'
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { firebaseConfig } from './config.js'

const app = getApps()[0] ?? initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
export {
  collection,
  deleteDoc,
  doc,
  onAuthStateChanged,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  signInAnonymously,
  updateDoc,
  writeBatch,
}
