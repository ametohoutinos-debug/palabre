"use client";

import dynamic from "next/dynamic";

const App = dynamic(() => import("@/components/App"), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-dvh place-items-center bg-bg">
      <span className="label text-faint">Palabre</span>
    </div>
  ),
});

export default function HomePage() {
  return <App />;
}
