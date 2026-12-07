'use client';
import BriefLibrary from '../../../components/brief-library';
export default function ReceiptPage() {
  return <main className="content-wrap"><h1>Brief payment receipt</h1><BriefLibrary receiptOnly /><p><a href="/brief/read">Read saved brief</a> · <a href="/brief">Checkout and recovery</a></p></main>;
}
