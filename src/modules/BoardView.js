'use strict';

class BoardView {
  // #region Static & State
  static SWIPE_THRESHOLD = 30;

  static getSwipeDirection(dx, dy) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < BoardView.SWIPE_THRESHOLD) {
      return null;
    }

    if (Math.abs(dx) > Math.abs(dy)) {
      return dx > 0 ? 'right' : 'left';
    }

    return dy > 0 ? 'down' : 'up';
  }

  renderedBlocks = new Map();
  swipeStart = null;
  // #endregion Static & State

  // #region Lifecycle
  constructor(game) {
    this.gameStatuses = game.constructor.STATUSES;
    this.gameDirections = game.constructor.DIRECTIONS;
    this.game = game;
    this.initUIEvents();
    this.render();
    this.showRestartButton();
  }

  initUIEvents() {
    const target = this.game.gameUI.gameField;

    this.listeners = [
      [this.game.gameUI.startButton, 'click', this.startButtonHandler],
      [document, 'keydown', this.keyDownHandler],
      [target, 'pointerdown', this.pointerDownHandler],
      [target, 'pointerup', this.pointerUpHandler],
      [target, 'pointercancel', this.pointerCancelHandler],
    ];

    this.listeners.forEach(([eventTarget, type, handler]) =>
      eventTarget?.addEventListener(type, handler),
    );
  }

  destroy() {
    this.listeners.forEach(([eventTarget, type, handler]) =>
      eventTarget?.removeEventListener(type, handler),
    );
    this.listeners = [];
    this.clearBlockElements();
  }
  // #endregion LifeCycle

  // #region Handlers

  keyDownHandler = (e) => {
    const [direction] =
      Object.entries(this.gameDirections).find(([, key]) => key === e.key) ??
      [];

    if (!direction) return;

    document.activeElement?.blur();
    e.preventDefault();

    this.handleMove(direction);
  };

  pointerDownHandler = (e) => {
    this.swipeStart = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  pointerUpHandler = (e) => {
    if (!this.swipeStart) return;

    const dx = e.clientX - this.swipeStart.x;
    const dy = e.clientY - this.swipeStart.y;

    this.swipeStart = null;

    const direction = BoardView.getSwipeDirection(dx, dy);

    if (direction) {
      this.handleMove(direction);
    }
  };

  pointerCancelHandler = () => {
    this.swipeStart = null;
  };

  startButtonHandler = () => {
    if (this.game.status === this.gameStatuses.idle) {
      this.start();
    } else {
      this.restart();
    }
  };

  // #endregion Handlers

  // #region Commands
  start() {
    this.game.start();
    this.render();
  }

  restart() {
    this.game.restart();
    this.clearBlockElements();
    this.render();
  }

  handleMove(direction) {
    const { status: gameStatus } = this.game;
    const { playing, win } = this.gameStatuses;

    if (!Object.hasOwn(this.gameDirections, direction)) {
      return;
    }

    if (gameStatus !== playing && gameStatus !== win) return;

    this.game.move(this.gameDirections[direction]);
    this.showRestartButton();
    this.render();
  }

  // #endregion

  // #region View mechanic

  showRestartButton() {
    if (!this.game.hasMoved) {
      return;
    }

    const startButton = this.game.gameUI.startButton;

    if (!startButton) {
      return;
    }

    startButton.textContent = 'Restart';
    startButton.classList.remove('start');
    startButton.classList.add('restart');
  }

  // #endregion View mechanic

  // #region Render
  render() {
    const { board, score, status: gameStatus } = this.game;
    const { win, lose, idle } = this.gameStatuses;
    const { gameUI } = this.game;

    if (!gameUI.gameField) {
      return;
    }

    if (gameUI.gameScore) {
      gameUI.gameScore.textContent = score;
    }

    gameUI.messageStart?.classList.toggle('hidden', gameStatus !== idle);

    gameUI.messageLose?.classList.toggle('hidden', gameStatus !== lose);

    gameUI.messageWin?.classList.toggle('hidden', gameStatus !== win);

    if (!gameUI.gameWrapper) {
      return;
    }

    board.forEach((row, rowIndex) =>
      row.forEach((block, colIndex) => {
        if (block) {
          const slotElement = gameUI.gameField.rows[rowIndex].cells[colIndex];

          this.renderBlockElement(slotElement, block, rowIndex, colIndex);
        }
      }),
    );
  }

  renderBlockElement(slotElement, block, row, col) {
    const { renderedBlocks } = this;

    let blockElement = renderedBlocks.get(block.id);

    this.deleteMergedBlockElements(row, col);

    if (!blockElement) {
      blockElement = this.createBlockElement(block, slotElement);
    } else {
      this.placeBlockElement(blockElement, slotElement);
    }

    this.setBlockElementClasses(blockElement, block, row, col);
    blockElement.textContent = block.value;
  }

  setBlockElementClasses(blockElement, { id, value }, row, col) {
    const { newBlockIds, mergedBlocks } = this.game;
    const classes = ['field-overlay'];

    classes.push(`field-overlay--${value}`);

    if (newBlockIds.has(id)) {
      classes.push('field-overlay--new');
    }

    if (mergedBlocks[row]?.[col]) {
      classes.push('field-overlay--join');
    }

    blockElement.className = classes.join(' ');
  }

  deleteMergedBlockElements(row, col) {
    const mergedBlock = this.game.mergedBlocks[row]?.[col];

    if (!mergedBlock) {
      return;
    }

    const { renderedBlocks } = this;
    const mergedBlockId = mergedBlock.id;

    const mergedBlockElement = renderedBlocks.get(mergedBlockId);

    renderedBlocks.delete(mergedBlockId);
    mergedBlockElement?.remove();
  }

  createBlockElement(block, slotElement) {
    const { gameWrapper } = this.game.gameUI;
    const { renderedBlocks } = this;
    const blockElement = document.createElement('div');

    gameWrapper.append(blockElement);
    this.placeBlockElement(blockElement, slotElement, { animate: false });
    renderedBlocks.set(block.id, blockElement);

    return blockElement;
  }

  clearBlockElements() {
    const { renderedBlocks } = this;

    renderedBlocks.forEach((blockElement) => blockElement.remove());
    renderedBlocks.clear();
  }

  placeBlockElement(blockElement, slotElement, { animate = true } = {}) {
    const { gameWrapper } = this.game.gameUI;
    const wrapperRect = gameWrapper.getBoundingClientRect();
    const blockElementRect = slotElement.getBoundingClientRect();
    const blockLeft = blockElementRect.left - wrapperRect.left;
    const blockTop = blockElementRect.top - wrapperRect.top;

    if (!animate) {
      blockElement.style.transition = 'none';
    }

    blockElement.style.transform = `translate3d(${blockLeft}px, ${blockTop}px, 0)`;
    blockElement.style.width = `${blockElementRect.width}px`;
    blockElement.style.height = `${blockElementRect.height}px`;

    if (!animate) {
      void blockElement.offsetWidth;
      blockElement.style.transition = '';
    }
  }
  // #endregion Render
}

module.exports = BoardView;
