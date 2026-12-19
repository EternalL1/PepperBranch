'use client';

import { useState } from 'react';

/**
 * Your name and picture. Save turns on once something changed; Discard puts
 * it back. Demo data: saved on this page only, until the database.
 */
export function ProfileForm() {
  const [stored, setStored] = useState({ name: 'Ben Okafor', pic: null as string | null });
  const [name, setName] = useState(stored.name);
  const [pic, setPic] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const dirty = name.trim() !== stored.name || pic !== stored.pic;
  const initial = (name.trim() || stored.name)[0].toUpperCase();

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(true);
      document.getElementById('name')?.focus();
      return;
    }
    setStored({ name: name.trim(), pic });
    setName(name.trim());
    setSaved(true);
  }

  return (
    <form className="card card-b flex flex-col gap-6" noValidate onSubmit={save}>
      <div className="pic">
        <span className="av" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a hosted image */}
          {pic ? <img src={pic} alt="" /> : initial}
        </span>
        <div className="btn-row">
          <label className="btn small">
            {pic ? 'Change picture' : 'Choose a picture'}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setPic(URL.createObjectURL(f));
                  setSaved(false);
                }
                e.target.value = '';
              }}
            />
          </label>
          {pic && (
            <button className="btn quiet small" type="button" onClick={() => setPic(null)}>
              Remove
            </button>
          )}
        </div>
      </div>
      <div className="field">
        <label htmlFor="name">Name</label>
        <input
          id="name"
          type="text"
          value={name}
          autoComplete="name"
          aria-invalid={error || undefined}
          aria-describedby={error ? 'name-hint name-error' : 'name-hint'}
          onChange={(e) => {
            setName(e.target.value);
            setError(false);
            setSaved(false);
          }}
        />
        <p className="fine" id="name-hint">
          Shown next to your changes, versions and notes.
        </p>
        {error && (
          <p className="alert" id="name-error" role="alert">
            Your name can’t be empty.
          </p>
        )}
      </div>
      <div className="save-bar">
        <span className="meta" role="status">
          {saved && !dirty ? 'Saved' : ''}
        </span>
        {dirty && (
          <button
            className="btn quiet"
            type="button"
            onClick={() => {
              setName(stored.name);
              setPic(stored.pic);
              setError(false);
            }}
          >
            Discard
          </button>
        )}
        <button className="btn primary" type="submit" disabled={!dirty}>
          Save changes
        </button>
      </div>
    </form>
  );
}
