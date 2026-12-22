import type { ReactNode } from "react";

export const Item = ({ title, badges, text, meta, amount, children }: {
  title: ReactNode;
  badges?: ReactNode;
  text?: ReactNode;
  meta?: ReactNode;
  amount?: ReactNode;
  children: ReactNode;
}) => (
  <article className="card item">
    <div className="info">
      <div className="tline"><strong>{title}</strong>{badges}</div>
      {text && <span>{text}</span>}
      {meta && <span className="muted" style={{ fontSize: 13 }}>{meta}</span>}
    </div>
    {amount && <strong className="amount">{amount}</strong>}
    <div className="acts">{children}</div>
  </article>
);
