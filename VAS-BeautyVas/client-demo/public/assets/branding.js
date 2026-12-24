// A missing optional logo must not hide the salon name.
document.addEventListener(
  'error',
  (event) => {
    const logo = event.target;
    if (logo instanceof HTMLImageElement && logo.classList.contains('branch-logo'))
      logo.hidden = true;
  },
  true,
);
