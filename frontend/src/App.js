import React, { useEffect, useState } from 'react';
import axios from 'axios';
import './App.css';

const API_URL = "http://${window.location.hostname}:5000/api/tasks";
const DETAILS_KEY = 'taskManagerRetroDetails';
const CATEGORIES = ['Work', 'Personal', 'Study', 'Home'];
const DEFAULT_DETAILS = {
  description: '',
  dueDate: '',
  priority: 'Normal',
  category: 'Personal',
  important: false
};

const createEmptyDraft = () => ({ ...DEFAULT_DETAILS, title: '' });

const localDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDueDate = (value) => {
  if (!value) return 'No due date';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? 'No due date'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const safeClassName = (value) => value.toLowerCase().replace(/[^a-z0-9-]/g, '-');

function App() {
  const [tasks, setTasks] = useState([]);
  const [taskDetails, setTaskDetails] = useState({});
  const [activeFilter, setActiveFilter] = useState('all');
  const [isCategoryListOpen, setIsCategoryListOpen] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isClosed, setIsClosed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [now, setNow] = useState(new Date());
  const [draft, setDraft] = useState(createEmptyDraft);

  useEffect(() => {
    let isMounted = true;

    const fetchTasks = async () => {
      try {
        const res = await axios.get(API_URL);
        if (isMounted) {
          setTasks(Array.isArray(res.data) ? res.data : []);
        }
      } catch {
        if (isMounted) setNotice('Could not connect to the task server. Check that the backend is running.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchTasks();

    try {
      const savedDetails = window.localStorage.getItem(DETAILS_KEY);
      if (savedDetails) {
        const parsedDetails = JSON.parse(savedDetails);
        if (!parsedDetails || Array.isArray(parsedDetails) || typeof parsedDetails !== 'object') {
          throw new Error('Saved task details have an unexpected format.');
        }
        setTaskDetails(parsedDetails);
      }
    } catch (error) {
      setNotice(`Could not load saved task details: ${error.message}`);
    }

    const clock = window.setInterval(() => setNow(new Date()), 30_000);
    return () => {
      isMounted = false;
      window.clearInterval(clock);
    };
  }, []);

  const persistTaskDetails = (nextDetails) => {
    setTaskDetails(nextDetails);
    try {
      window.localStorage.setItem(DETAILS_KEY, JSON.stringify(nextDetails));
      return true;
    } catch {
      setNotice('Task details could not be saved in this browser. They may not remain after refresh.');
      return false;
    }
  };

  const detailsFor = (task) => ({
    ...DEFAULT_DETAILS,
    ...taskDetails[task._id]
  });

  const handleCreateTask = async (event) => {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) {
      setNotice('Enter a task title before saving.');
      return;
    }

    try {
      const res = await axios.post(API_URL, { title });
      setTasks((currentTasks) => [...currentTasks, res.data]);
      const details = {
        description: draft.description,
        dueDate: draft.dueDate,
        priority: draft.priority,
        category: draft.category,
        important: draft.important
      };
      const detailsSaved = persistTaskDetails({
        ...taskDetails,
        [res.data._id]: details
      });
      setDraft(createEmptyDraft());
      setIsModalOpen(false);
      if (detailsSaved) setNotice('Task saved.');
    } catch {
      setNotice('Could not save the task. Please try again.');
    }
  };

  const handleDeleteTask = async (taskId) => {
    try {
      await axios.delete(`${API_URL}/${taskId}`);
      setTasks((currentTasks) => currentTasks.filter((task) => task._id !== taskId));
      const nextDetails = { ...taskDetails };
      delete nextDetails[taskId];
      const detailsSaved = persistTaskDetails(nextDetails);
      if (detailsSaved) setNotice('Task deleted.');
    } catch {
      setNotice('Could not delete the task. Please try again.');
    }
  };

  const handleToggleComplete = async (task) => {
    try {
      const res = await axios.put(`${API_URL}/${task._id}`, { completed: !task.completed });
      setTasks((currentTasks) => currentTasks.map((item) => (
        item._id === task._id ? res.data : item
      )));
      setNotice(res.data.completed ? 'Task marked complete.' : 'Task marked active.');
    } catch {
      setNotice('Could not update task status. Please try again.');
    }
  };

  const handleToggleImportant = (task) => {
    const details = detailsFor(task);
    const detailsSaved = persistTaskDetails({
      ...taskDetails,
      [task._id]: { ...details, important: !details.important }
    });
    if (detailsSaved) {
      setNotice(details.important ? 'Task removed from Important.' : 'Task added to Important.');
    }
  };

  const today = localDateKey(now);
  const visibleTasks = tasks.filter((task) => {
    const details = detailsFor(task);
    if (activeFilter === 'today') return details.dueDate === today;
    if (activeFilter === 'upcoming') return details.dueDate > today;
    if (activeFilter === 'completed') return task.completed;
    if (activeFilter === 'important') return details.important;
    if (activeFilter.startsWith('category:')) {
      return details.category === activeFilter.slice('category:'.length);
    }
    return true;
  });

  const completedCount = tasks.filter((task) => task.completed).length;
  const completionPercent = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;
  const activeCategory = activeFilter.startsWith('category:')
    ? activeFilter.slice('category:'.length)
    : null;
  const viewTitle = activeCategory || ({
    all: 'All Tasks',
    today: 'Today',
    upcoming: 'Upcoming',
    completed: 'Completed',
    important: 'Important'
  }[activeFilter] || 'All Tasks');
  const dateTime = now.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });

  const countForFilter = (filter) => {
    if (filter === 'all') return tasks.length;
    if (filter === 'today') return tasks.filter((task) => detailsFor(task).dueDate === today).length;
    if (filter === 'upcoming') return tasks.filter((task) => detailsFor(task).dueDate > today).length;
    if (filter === 'completed') return completedCount;
    if (filter === 'important') return tasks.filter((task) => detailsFor(task).important).length;
    return 0;
  };

  const updateDraft = (field, value) => {
    setDraft((currentDraft) => ({ ...currentDraft, [field]: value }));
  };

  if (isClosed) {
    return (
      <main className="desktop-shell">
        <div className="desktop-shortcut">
          <button onClick={() => setIsClosed(false)} aria-label="Reopen TASK.EXE">
            <span aria-hidden="true">▣</span>
            <span>TASK.EXE</span>
          </button>
        </div>
        <section className="retro-dialog closed-dialog" aria-label="Application closed">
          <p>TASK.EXE is closed.</p>
          <button className="retro-button" onClick={() => setIsClosed(false)}>Open TASK.EXE</button>
        </section>
      </main>
    );
  }

  return (
    <main className="desktop-shell">
      <section className={`task-app${isMaximized ? ' is-maximized' : ''}`} aria-label="TASK.EXE Task Manager">
        <header className="window-titlebar">
          <div className="window-brand">
            <span className="window-app-icon" aria-hidden="true">▣</span>
            <strong>TASK.EXE</strong>
          </div>
          <time className="window-clock">{dateTime}</time>
          <div className="window-controls" aria-label="Window controls">
            <button onClick={() => setIsMinimized(!isMinimized)} aria-label={isMinimized ? 'Restore window' : 'Minimize window'}>
              {isMinimized ? '▢' : '−'}
            </button>
            <button onClick={() => setIsMaximized(!isMaximized)} aria-label={isMaximized ? 'Restore window size' : 'Maximize window'}>
              {isMaximized ? '❐' : '□'}
            </button>
            <button className="close-control" onClick={() => setIsClosed(true)} aria-label="Close TASK.EXE">×</button>
          </div>
        </header>

        {isMinimized ? (
          <div className="minimized-bar">
            <span>Window minimized</span>
            <button className="retro-button" onClick={() => setIsMinimized(false)}>Restore</button>
          </div>
        ) : (
          <>
            <div className="window-content">
              <aside className="sidebar" aria-label="Task navigation">
                <div className="sidebar-label">VIEWS</div>
                {[
                  ['all', '▤', 'All Tasks'],
                  ['today', '◷', 'Today'],
                  ['upcoming', '▦', 'Upcoming'],
                  ['completed', '✓', 'Completed'],
                  ['important', '★', 'Important']
                ].map(([filter, icon, label]) => (
                  <button
                    className={`nav-item${activeFilter === filter ? ' is-active' : ''}`}
                    key={filter}
                    onClick={() => setActiveFilter(filter)}
                  >
                    <span className="nav-icon" aria-hidden="true">{icon}</span>
                    <span>{label}</span>
                    <span className="nav-count">{countForFilter(filter)}</span>
                  </button>
                ))}

                <button
                  className={`category-toggle${activeCategory ? ' is-active' : ''}`}
                  onClick={() => setIsCategoryListOpen(!isCategoryListOpen)}
                  aria-expanded={isCategoryListOpen}
                >
                  <span className="nav-icon" aria-hidden="true">▣</span>
                  <span>Categories</span>
                  <span className="category-chevron">{isCategoryListOpen ? '−' : '+'}</span>
                </button>
                {isCategoryListOpen && (
                  <div className="category-list">
                    {CATEGORIES.map((category, index) => {
                      const count = tasks.filter((task) => detailsFor(task).category === category).length;
                      return (
                        <button
                          className={`category-item${activeCategory === category ? ' is-active' : ''}`}
                          key={category}
                          onClick={() => setActiveFilter(`category:${category}`)}
                        >
                          <span className={`category-swatch swatch-${index}`} aria-hidden="true" />
                          <span>{category}</span>
                          <span className="nav-count">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="progress-panel">
                  <div className="progress-heading">
                    <span>COMPLETION</span>
                    <strong>{completionPercent}%</strong>
                  </div>
                  <div
                    className="progress-track"
                    role="progressbar"
                    aria-label="Task completion"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-valuenow={completionPercent}
                  >
                    <span style={{ width: `${completionPercent}%` }} />
                  </div>
                  <p>{completedCount} of {tasks.length} tasks done</p>
                </div>
              </aside>

              <section className="main-panel" aria-label="Task list">
                <div className="main-toolbar">
                  <div>
                    <span className="panel-kicker">TASK MANAGER</span>
                    <h1>{viewTitle}</h1>
                  </div>
                  <button className="new-task-button" onClick={() => setIsModalOpen(true)}>
                    <span aria-hidden="true">＋</span> NEW TASK
                  </button>
                </div>

                {notice && (
                  <div className="notice-bar" role="status">
                    <span>{notice}</span>
                    <button onClick={() => setNotice('')} aria-label="Dismiss notification">×</button>
                  </div>
                )}

                <div className="task-list-heading">
                  <span>{isLoading ? 'LOADING TASKS…' : `${visibleTasks.length} ITEM${visibleTasks.length === 1 ? '' : 'S'}`}</span>
                  <span>SUBJECT / DETAILS</span>
                </div>

                {isLoading ? (
                  <div className="empty-panel">Reading task file…</div>
                ) : visibleTasks.length === 0 ? (
                  <div className="empty-panel">
                    <span className="empty-computer" aria-hidden="true">▣</span>
                    <strong>No tasks in this view</strong>
                    <span>Create a task or choose another folder.</span>
                  </div>
                ) : (
                  <ul className="task-list">
                    {visibleTasks.map((task) => {
                      const details = detailsFor(task);
                      const category = CATEGORIES.includes(details.category) ? details.category : 'Personal';
                      return (
                        <li
                          className={`task-item task-category-${safeClassName(category)}${task.completed ? ' is-complete' : ''}`}
                          key={task._id}
                        >
                          <label className="task-check">
                            <input
                              type="checkbox"
                              checked={Boolean(task.completed)}
                              onChange={() => handleToggleComplete(task)}
                              aria-label={`Mark ${task.title} ${task.completed ? 'active' : 'complete'}`}
                            />
                            <span aria-hidden="true" />
                          </label>
                          <div className="task-copy">
                            <div className="task-title-line">
                              <strong>{task.title}</strong>
                              {details.important && <span className="important-tag">★ IMPORTANT</span>}
                            </div>
                            <p>{details.description || 'No description provided.'}</p>
                            <div className="task-meta">
                              <span className={`category-tag category-${safeClassName(category)}`}>{category}</span>
                              <span className={`priority-tag priority-${safeClassName(details.priority)}`}>{details.priority} priority</span>
                              <span className="due-date">▣ {formatDueDate(details.dueDate)}</span>
                            </div>
                          </div>
                          <div className="task-actions">
                            <button
                              className={`important-button${details.important ? ' is-important' : ''}`}
                              onClick={() => handleToggleImportant(task)}
                              aria-label={details.important ? `Remove ${task.title} from Important` : `Mark ${task.title} important`}
                              aria-pressed={Boolean(details.important)}
                            >
                              {details.important ? '★' : '☆'}
                            </button>
                            <button
                              className="delete-button"
                              onClick={() => handleDeleteTask(task._id)}
                              aria-label={`Delete ${task.title}`}
                            >
                              DEL
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <footer className="status-bar">
              <span className="status-indicator" />
              <span>{isLoading ? 'LOADING' : 'READY'}</span>
              <span className="status-divider">|</span>
              <span>{tasks.length} task{tasks.length === 1 ? '' : 's'} in list</span>
              <span className="status-spacer" />
              <span>DETAILS SAVED IN THIS BROWSER</span>
            </footer>
          </>
        )}

        {isModalOpen && (
          <div className="modal-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsModalOpen(false);
          }}>
            <section className="retro-dialog task-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
              <header className="dialog-titlebar">
                <strong id="dialog-title">NEW TASK</strong>
                <button onClick={() => setIsModalOpen(false)} aria-label="Close new task dialog">×</button>
              </header>
              <form className="task-form" onSubmit={handleCreateTask}>
                <label>
                  Task title
                  <input
                    autoFocus
                    value={draft.title}
                    onChange={(event) => updateDraft('title', event.target.value)}
                    maxLength="140"
                    required
                  />
                </label>
                <label>
                  Description
                  <textarea
                    value={draft.description}
                    onChange={(event) => updateDraft('description', event.target.value)}
                    rows="3"
                    maxLength="500"
                  />
                </label>
                <div className="form-grid">
                  <label>
                    Due date
                    <input
                      type="date"
                      value={draft.dueDate}
                      onChange={(event) => updateDraft('dueDate', event.target.value)}
                    />
                  </label>
                  <label>
                    Priority
                    <select value={draft.priority} onChange={(event) => updateDraft('priority', event.target.value)}>
                      <option>Low</option>
                      <option>Normal</option>
                      <option>High</option>
                    </select>
                  </label>
                </div>
                <div className="form-grid">
                  <label>
                    Category
                    <select value={draft.category} onChange={(event) => updateDraft('category', event.target.value)}>
                      {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
                    </select>
                  </label>
                  <label className="important-field">
                    <input
                      type="checkbox"
                      checked={draft.important}
                      onChange={(event) => updateDraft('important', event.target.checked)}
                    />
                    Mark as important
                  </label>
                </div>
                <div className="dialog-actions">
                  <button className="retro-button" type="button" onClick={() => setIsModalOpen(false)}>Cancel</button>
                  <button className="retro-button primary-button" type="submit">Save task</button>
                </div>
              </form>
            </section>
          </div>
        )}
      </section>
    </main>
  );
}

export default App;
