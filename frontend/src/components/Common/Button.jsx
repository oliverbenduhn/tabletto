function Button({ children, variant = 'primary', className = '', ...props }) {
  return (
    <button className={`workplace-button ${className}`} data-variant={variant} {...props}>
      {children}
    </button>
  );
}

export default Button;
