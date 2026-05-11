import { Component, HostListener, OnDestroy } from '@angular/core';

type Direction = 'up' | 'down' | 'left' | 'right';
type GameState = 'ready' | 'playing' | 'paused' | 'over';

interface Cell {
  row: number;
  col: number;
}

interface Level {
  name: string;
  speed: number;
  points: number;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnDestroy {
  readonly boardSize = 21;
  readonly levels: Level[] = [
    { name: 'Chill', speed: 150, points: 8 },
    { name: 'Swift', speed: 105, points: 12 },
    { name: 'Frenzy', speed: 72, points: 18 },
  ];
  readonly cells = Array.from({ length: this.boardSize * this.boardSize }, (_, index) => ({
    row: Math.floor(index / this.boardSize),
    col: index % this.boardSize,
  }));

  snake: Cell[] = [];
  food: Cell = { row: 0, col: 0 };
  direction: Direction = 'right';
  nextDirection: Direction = 'right';
  state: GameState = 'ready';
  score = 0;
  bestScore = Number(localStorage.getItem('snake-best-score') ?? 0);
  selectedLevel = this.levels[1];

  private gameTimer: number | undefined;
  private touchStart: Cell | undefined;

  constructor() {
    this.resetBoard();
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }

  get statusText(): string {
    const messages: Record<GameState, string> = {
      ready: 'Ready',
      playing: 'Hunting',
      paused: 'Paused',
      over: 'Game Over',
    };

    return messages[this.state];
  }

  get actionLabel(): string {
    return this.state === 'playing' ? 'Pause' : this.state === 'paused' ? 'Resume' : 'Start';
  }

  get snakeLength(): number {
    return this.snake.length;
  }

  get progress(): number {
    return Math.min(100, Math.round((this.snake.length / (this.boardSize * this.boardSize)) * 100));
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyboard(event: KeyboardEvent): void {
    const keyMap: Record<string, Direction> = {
      ArrowUp: 'up',
      w: 'up',
      W: 'up',
      ArrowDown: 'down',
      s: 'down',
      S: 'down',
      ArrowLeft: 'left',
      a: 'left',
      A: 'left',
      ArrowRight: 'right',
      d: 'right',
      D: 'right',
    };

    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      this.toggleGame();
      return;
    }

    if (event.key === 'Escape') {
      this.pause();
      return;
    }

    const chosenDirection = keyMap[event.key];
    if (chosenDirection) {
      event.preventDefault();
      this.changeDirection(chosenDirection);
    }
  }

  toggleGame(): void {
    if (this.state === 'playing') {
      this.pause();
      return;
    }

    if (this.state === 'over') {
      this.resetBoard();
    }

    this.state = 'playing';
    this.startTimer();
  }

  restart(): void {
    this.resetBoard();
    this.state = 'playing';
    this.startTimer();
  }

  pause(): void {
    if (this.state !== 'playing') {
      return;
    }

    this.state = 'paused';
    this.stopTimer();
  }

  selectLevel(level: Level): void {
    this.selectedLevel = level;

    if (this.state === 'playing') {
      this.startTimer();
    }
  }

  changeDirection(direction: Direction): void {
    if (this.state !== 'playing' && this.state !== 'ready') {
      return;
    }

    if (this.isOpposite(direction, this.direction)) {
      return;
    }

    this.nextDirection = direction;

    if (this.state === 'ready') {
      this.toggleGame();
    }
  }

  cellClass(cell: Cell): string {
    const snakeIndex = this.snake.findIndex((segment) => this.matches(segment, cell));

    if (snakeIndex === 0) {
      return `snake-head face-${this.direction}`;
    }

    if (snakeIndex === this.snake.length - 1) {
      return `snake-tail face-${this.segmentDirection(snakeIndex)}`;
    }

    if (snakeIndex > 0) {
      return `snake-body scale-${snakeIndex % 3}`;
    }

    if (this.matches(this.food, cell)) {
      return 'food';
    }

    return '';
  }

  onTouchStart(event: TouchEvent): void {
    const touch = event.touches[0];
    this.touchStart = { row: touch.clientY, col: touch.clientX };
  }

  onTouchEnd(event: TouchEvent): void {
    if (!this.touchStart) {
      return;
    }

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - this.touchStart.col;
    const deltaY = touch.clientY - this.touchStart.row;
    const isHorizontal = Math.abs(deltaX) > Math.abs(deltaY);

    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 24) {
      return;
    }

    this.changeDirection(isHorizontal ? (deltaX > 0 ? 'right' : 'left') : deltaY > 0 ? 'down' : 'up');
    this.touchStart = undefined;
  }

  private startTimer(): void {
    this.stopTimer();
    this.gameTimer = window.setInterval(() => this.tick(), this.selectedLevel.speed);
  }

  private stopTimer(): void {
    if (this.gameTimer) {
      window.clearInterval(this.gameTimer);
      this.gameTimer = undefined;
    }
  }

  private resetBoard(): void {
    const middle = Math.floor(this.boardSize / 2);
    this.snake = [
      { row: middle, col: middle },
      { row: middle, col: middle - 1 },
      { row: middle, col: middle - 2 },
    ];
    this.food = { row: middle, col: middle + 5 };
    this.direction = 'right';
    this.nextDirection = 'right';
    this.score = 0;
    this.state = 'ready';
    this.stopTimer();
  }

  private tick(): void {
    this.direction = this.nextDirection;

    const head = this.snake[0];
    const nextHead = this.wrapPosition({
      row: head.row + (this.direction === 'down' ? 1 : this.direction === 'up' ? -1 : 0),
      col: head.col + (this.direction === 'right' ? 1 : this.direction === 'left' ? -1 : 0),
    });
    const ateFood = this.matches(nextHead, this.food);
    const bodyToCheck = ateFood ? this.snake : this.snake.slice(0, -1);

    if (bodyToCheck.some((segment) => this.matches(segment, nextHead))) {
      this.endGame();
      return;
    }

    this.snake = [nextHead, ...this.snake];

    if (ateFood) {
      this.score += this.selectedLevel.points;
      this.bestScore = Math.max(this.bestScore, this.score);
      localStorage.setItem('snake-best-score', String(this.bestScore));
      this.food = this.createFood();
      return;
    }

    this.snake.pop();
  }

  private createFood(): Cell {
    const emptyCells = this.cells.filter(
      (cell) => !this.snake.some((segment) => this.matches(segment, cell)),
    );
    return emptyCells[Math.floor(Math.random() * emptyCells.length)] ?? this.food;
  }

  private endGame(): void {
    this.state = 'over';
    this.stopTimer();
  }

  private wrapPosition(cell: Cell): Cell {
    return {
      row: (cell.row + this.boardSize) % this.boardSize,
      col: (cell.col + this.boardSize) % this.boardSize,
    };
  }

  private matches(first: Cell, second: Cell): boolean {
    return first.row === second.row && first.col === second.col;
  }

  private segmentDirection(index: number): Direction {
    const segment = this.snake[index];
    const previousSegment = this.snake[index - 1] ?? segment;
    const rowDelta = this.shortestDelta(previousSegment.row, segment.row);
    const colDelta = this.shortestDelta(previousSegment.col, segment.col);

    if (Math.abs(colDelta) > Math.abs(rowDelta)) {
      return colDelta > 0 ? 'right' : 'left';
    }

    return rowDelta > 0 ? 'down' : 'up';
  }

  private shortestDelta(from: number, to: number): number {
    const directDelta = to - from;

    if (Math.abs(directDelta) <= 1) {
      return directDelta;
    }

    return directDelta > 0 ? directDelta - this.boardSize : directDelta + this.boardSize;
  }

  private isOpposite(first: Direction, second: Direction): boolean {
    return (
      (first === 'up' && second === 'down') ||
      (first === 'down' && second === 'up') ||
      (first === 'left' && second === 'right') ||
      (first === 'right' && second === 'left')
    );
  }
}
