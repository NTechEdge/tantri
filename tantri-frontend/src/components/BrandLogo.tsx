export function BrandLogo({
  light = false,
  className = '',
}: {
  light?: boolean;
  className?: string;
}) {
  return (
    <span className={`brand-logo${light ? ' light' : ''}${className ? ` ${className}` : ''}`}>
      <img src="/img/logo-mark.svg" alt="" aria-hidden="true" />
      <span className="brand-wordmark">
        <b>TANTRI</b>
        <span>WOVEN IN BENGAL</span>
      </span>
    </span>
  );
}
