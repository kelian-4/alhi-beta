import gsap from 'gsap';

const DURATION = 0.45;

export class Fade {
  private readonly element: HTMLElement;

  constructor(parent: HTMLElement) {
    this.element = document.createElement('div');
    this.element.className = 'fade';
    parent.append(this.element);
  }

  out(): Promise<void> {
    return new Promise((resolve) => {
      gsap.to(this.element, { opacity: 1, duration: DURATION, ease: 'power1.inOut', onComplete: resolve });
    });
  }

  in(): Promise<void> {
    return new Promise((resolve) => {
      gsap.to(this.element, { opacity: 0, duration: DURATION, ease: 'power1.inOut', onComplete: resolve });
    });
  }
}
