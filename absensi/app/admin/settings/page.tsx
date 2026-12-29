"use client";

import ArduinoSettings from "../arduino-settings";

export default function SettingsPage() {
  return (
    <div className="min-h-screen px-4 py-8 text-slate-800 sm:px-6 sm:py-10">
      <main className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <section className="ui-card ui-rise p-6 sm:p-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="ui-eyebrow">SIPTARA · Admin</p>
              <h1 className="ui-title mt-1">Pengaturan</h1>
              <p className="ui-subtitle">Konfigurasi perangkat dan sistem</p>
            </div>
            <a href="/admin" className="ui-btn-secondary">
              ← Kembali ke Admin
            </a>
          </div>
        </section>

        {/* Arduino Settings Section */}
        <section className="ui-card p-6 sm:p-8">
          <ArduinoSettings />
        </section>
      </main>
    </div>
  );
}
