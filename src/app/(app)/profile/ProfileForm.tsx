'use client';

import { useState } from 'react';
import { Said, useSaid } from '@/components/app/Said';
import { attempt } from '@/lib/attempt';
import { saveName } from './actions';

/**
 * Your name and picture. Save turns on once something changed; Discard puts
 * it back. With `live`, the name is saved to your profile in the database;
 * pictures come with file storage, so for now they're only tried on the
 * sample profile (and kept on this page).
 */
export function ProfileForm({ initialName, live }: { initialName: string; live: boolean }) {
  const [stored, setStored] = useState({ name: initialName, pic: null as string | null });
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(stored.name);
  const [pic, setPic] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useSaid<boolean>();
  const [problem, setProblem] = useState('');
  const dirty = name.trim() !== stored.name || pic !== stored.pic;
  const initial = (name.trim() || stored.name)[0].toUpperCase();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(true);
      document.getElementById('name')?.focus();
      return;
    }
    setSaving(true);
    setProblem('');
    let why = 'Your profile didn’t save. Try again.';
    const ok = await attempt(() => saveName(name), (message) => {
      why = message;
      return false;
    });
    setSaving(false);
    if (!ok) {
      setProblem(why);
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
        {!live && (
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
        )}
      </div>
      <div className="field">
        <label htmlFor="name">Name</label>
        <input
          id="name"
          type="text"
          maxLength={80}
          value={name}
          autoComplete="name"
          aria-invalid={error || undefined}
          aria-describedby={error ? 'name-hint name-error' : 'name-hint'}
          onChange={(e) => {
            setName(e.target.value);
            setError(false);
            setSaved(null);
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
      {problem && (
        <p className="alert" role="alert">
          {problem}
        </p>
      )}
      <div className="save-bar">
        <Said>{saved && !dirty ? 'Saved' : null}</Said>
        {dirty && (
          <button
            className="btn quiet"
            type="button"
            onClick={() => {
              setName(stored.name);
              setPic(stored.pic);
              setError(false);
              setProblem('');
            }}
          >
            Discard
          </button>
        )}
        <button className="btn primary" type="submit" disabled={!dirty || saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}
