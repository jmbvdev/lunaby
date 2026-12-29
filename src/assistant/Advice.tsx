import { useState } from "react";
import { useLocale } from "../locales/useLocale.ts";
import { classify, topics, type Topic } from "./model.ts";

export function Advice({ guide, compareFix }: { guide: string[]; compareFix?: () => void }) {
  const t = useLocale();
  const [topic, choose] = useState<Topic | null>("fix");
  return (
    <section className="advice">
      <div className="topics">
        {topics.map((key) => (
          <button type="button" key={key} aria-pressed={key === topic} onClick={() => choose(key)}>
            {t[key]}
          </button>
        ))}
      </div>
      <div role="status">
        <p>{topic ? guide[topics.indexOf(topic) + 1] : t.uncertain}</p>
        {topic === "fix" && compareFix && (
          <pre>
            <code>{'<button id="cart" aria-label="View cart">…</button>'}</code>
          </pre>
        )}
      </div>
      {topic === "fix" && compareFix && (
        <button className="apply" type="button" onClick={compareFix}>
          {t.compareFix} ↑
        </button>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          choose(classify(t.training, String(new FormData(event.currentTarget).get("question"))));
        }}
      >
        <label htmlFor="question">
          <span aria-hidden="true">✦ </span>
          {t.assistant}
        </label>
        <div className="ask">
          <input
            id="question"
            name="question"
            placeholder={t.question}
            required
            maxLength={160}
            autoComplete="off"
          />
          <button className="dark" type="submit">
            {t.ask} ↑
          </button>
        </div>
      </form>
      <small>{t.model}</small>
    </section>
  );
}
