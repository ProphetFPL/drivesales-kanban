# Project Specification: Internal Company Kanban \& Task Management Application

## 1\. Project Overview

The objective is to develop a private, web-based project and task management application for internal company use. The application should be a simplified alternative to Trello, retaining its intuitive Kanban-based interface and essential task management capabilities while avoiding unnecessary complexity and features that are not relevant to the company's workflow.

The primary purpose of the application is to allow employees and management to organize projects, manage tasks, distribute responsibilities, communicate about individual tasks, and monitor the progress of different teams.

The company will have one central workspace containing multiple boards, with each board representing a separate team, department, project, or operational workflow.

The application should be accessible through a web browser, support multiple users simultaneously, and store all information in a centralized database.

The application is intended exclusively for internal company use. There is no requirement for public registration, external customer accounts, third-party integrations, or performance measurement.

The design should be clean, modern, intuitive, and visually similar to Trello. Users should be able to understand the interface without extensive training.

The most important development principle is simplicity. Every feature should have a clear purpose, and the application should not become unnecessarily complicated.

## 2\. Workspace Structure

The application should contain one company-wide workspace.

All employees should have visibility of every board, list, and card within the company workspace, regardless of the team to which they belong.

The workspace should serve as the central environment from which all company activities are organized.

Within this workspace, users should be able to access separate boards.

Examples of boards could include:

* Survey Team
* Cubing Team
* Quality Control
* Management
* Other operational teams

These are examples only. Workspace administrators should be able to create, rename, configure, and delete boards as necessary.

Each board should function independently and have its own lists, cards, labels, and assigned board administrators.

Board membership should determine administrative responsibility, not visibility. All users can view all boards.

The workspace administrator should have full control over the entire company workspace.

## 3\. User Accounts and Permissions

The application should support three user roles:

### 3.1 Workspace Administrator

The workspace administrator has complete control over the application.

Responsibilities and permissions include:

* Create and manage employee accounts.
* Assign user roles.
* Create, edit, and delete boards.
* Appoint and remove board administrators.
* Manage all boards.
* Create and manage board templates.
* Create, edit, move, archive, and restore cards.
* Manage labels.
* Assign employees to cards.
* View and participate in all card discussions.
* Access all workspace information.
* Manage workspace settings.

The workspace administrator should be able to perform all actions available to board administrators.

### 3.2 Board Administrator

Board administrators are responsible for managing individual boards assigned to them.

They should be able to:

* View all boards in the company workspace.
* Create and edit cards on boards they administer.
* Move cards between lists.
* Assign multiple employees to cards.
* Add and edit labels on their boards.
* Upload and manage attachments.
* Archive and restore cards.
* Participate in card discussions.
* Manage the lists within their assigned boards.

Board administrators must not be able to modify boards they do not administer or change workspace-level settings.

They should not be able to create or delete company workspace accounts.

### 3.3 Viewer

Viewers are employees who need access to company information without having administrative responsibilities.

They should be able to:

* View every board.
* View all lists and cards.
* View task descriptions and assigned employees.
* Download and view permitted attachments.
* Read existing comments.
* Add comments to cards.
* Receive notifications.

They must not be able to:

* Create boards.
* Create or edit cards.
* Move cards.
* Assign employees.
* Modify labels.
* Manage lists.
* Archive or restore cards.
* Manage user accounts.

Viewers should have read-only access to the management functionality but retain the ability to participate in discussions.

### 3.4 Permission Enforcement

Permissions must be enforced on the backend and within the database, not only by hiding buttons in the frontend.

Supabase Row Level Security (RLS) should be configured to prevent unauthorized database operations.

The system must distinguish between viewing a board and administering it.

Since everyone can view everything, board membership must never be used as a restriction on read access.

## 4\. Board Management

The board system is one of the application's main components.

The board overview should display all company boards in an organized layout.

Each board should have:

* Board name.
* Optional description.
* Board administrators.
* Creation date.
* Last updated information.
* Number of active cards.
* Access to board settings.

Users should be able to open a board and access its Kanban interface.

Workspace administrators should be able to create new boards.

When creating a board, the administrator should have the option to:

1. Start with a blank board.
2. Select an existing board template.
3. Copy an existing board structure, if this functionality is included in a later development phase.

Board administrators should be able to modify the boards assigned to them.

## 5\. Lists and Board Templates

Every board should consist of lists representing different stages of a workflow.

The application should support predefined board templates with customizable lists.

For example, a standard task management template could contain:

* To Do
* In Progress
* Completed

An extended workflow template could contain:

* Backlog
* To Do
* In Progress
* Under Review
* On Hold
* Completed

These are examples rather than mandatory lists.

The application should allow administrators to create templates with their own list structures.

When a template is selected, the application should automatically generate the corresponding lists on the new board.

After creation, board administrators should be able to:

* Rename lists.
* Add new lists.
* Delete lists.
* Reorder lists.
* Move cards between lists.

List order should be customizable through drag-and-drop functionality.

The application should not force every board to use the same workflow.

Templates should be reusable, and modifying an existing board should not automatically modify boards previously created from that template.

## 6\. Card Management

Cards represent individual tasks or responsibilities.

They are the most important functional component of the application.

A card should contain the following information:

### 6.1 Task Name

Every card must have a title.

The title should be visible directly on the Kanban board.

### 6.2 Description

Each card should have a description field where administrators can provide detailed instructions, relevant information, or explanations.

The description should support basic text formatting.

### 6.3 Assigned Employees

A single card must support multiple assigned employees.

Users should be selectable from the existing company employee database.

The card should display all assigned employees, preferably using profile images or initials.

The system must store assignments through a many-to-many relationship between cards and users.

Removing an employee from a card must not delete the employee's account.

### 6.4 Labels

Cards should support multiple labels.

Labels should help categorize tasks and visually distinguish different types of work.

Each label should have:

* Name.
* Color.
* Optional description.

Labels should be manageable by workspace administrators and board administrators within their assigned boards.

### 6.5 Attachments

Users with the appropriate permissions should be able to attach files to cards.

The system should support common file formats, including:

* PDF
* JPG
* PNG
* DOCX
* XLSX
* CSV
* Other commonly used business file formats

Files should be stored using Supabase Storage.

The database should store file metadata and references rather than storing large file contents directly in PostgreSQL.

Attachments should be associated with their respective cards.

Storage access must be protected through appropriate authorization rules. Files should not be publicly accessible through unrestricted permanent URLs.

### 6.6 Comments

Every card should have a comment section.

All three user roles should be able to participate in discussions.

Users should be able to:

* Write comments.
* See the author of each comment.
* See when a comment was posted.
* Read previous discussions.

Comments should appear chronologically.

The application should also support notifications when someone comments on a card relevant to another user.

### 6.7 Card Movement

Cards should be movable between lists through drag-and-drop functionality.

The card's position and associated list must be updated in the database.

Changes should be reflected for other users without requiring a manual page refresh.

### 6.8 Archiving and Restoration

Cards should not need to be permanently deleted when they are no longer relevant.

Instead, users with administrative permissions should be able to archive cards.

Archived cards should disappear from the active board but remain stored in the database.

The application should include an archive section where administrators can:

* View archived cards.
* Restore previously archived cards.
* Return restored cards to an appropriate list.

Archiving must preserve the card's description, assignments, labels, attachments, comments, and historical information.

There is no requirement for due dates or deadline management.

## 7\. Search Functionality

The application should include global search functionality.

Users should be able to search for:

* Board names.
* Task names.
* Task descriptions.
* Employee names.
* Labels.

Search results should identify the board and list containing each matching card.

Selecting a search result should open the relevant card.

Search must respect the user's permissions. Since all users have company-wide visibility, all users should be able to search all boards.

## 8\. Notifications

The application should support both in-app notifications and email notifications.

Notifications should be generated by relevant actions within the application.

The initial notification events should include:

* A user being assigned to a card.
* A user being removed from a card.
* A user being mentioned in a comment, if mentions are implemented.
* A new comment being posted on a card assigned to the user.
* A card being moved to another list.
* An invitation or account creation notification.

The application should include a notification center accessible through the main navigation.

Users should be able to:

* View notifications.
* Mark notifications as read.
* Access the relevant card directly from a notification.

Email notifications should be delivered through a transactional email service such as Resend.

Email delivery should be handled server-side, not directly from the browser.

The system should prevent duplicate notifications and avoid notifying users about their own actions unnecessarily.

Notification preferences should be configurable so that employees can control which email notifications they receive.

## 9\. Application Interface and Design

The interface should follow the general design philosophy of Trello.

The objective is to create an intuitive application with minimal navigation complexity.

The design should be modern, clean, professional, and consistent across all pages.

### 9.1 Login Page

The application should have a dedicated login page.

Users should authenticate using their company accounts.

Public registration should be disabled.

Only workspace administrators should be able to create or authorize employee accounts.

### 9.2 Main Navigation

The main application navigation should include:

* Home
* All Boards
* Members
* Search
* Notifications
* Settings

The navigation should be accessible through a persistent sidebar on desktop.

### 9.3 Home Page

The Home page should serve as the starting point after login.

It should display:

* Recently updated boards.
* Recently modified cards.
* Tasks assigned to the logged-in employee.
* Recently completed tasks.
* Recent notifications.

This page should remain simple and should not become a complex analytics dashboard.

### 9.4 Boards Overview

The Boards page should display all company boards.

Users should be able to search for boards and open them.

Workspace administrators should have a visible option to create a new board.

### 9.5 Kanban Board Interface

The board should display its lists horizontally.

Each list should contain its corresponding cards.

Cards should display their task name, assigned employees, and labels.

The interface should support drag-and-drop operations.

Clicking a card should open a detailed card window without navigating away from the board.

The board should remain usable when it contains many lists and cards.

### 9.6 Card Detail Window

The card detail window should display all card information in an organized layout.

The task name and description should be easy to identify.

Assignments, labels, attachments, and comments should be grouped logically.

Administrative users should see editing controls, while viewers should see the same information without editing controls.

## 10\. Database Architecture

The application should use PostgreSQL through Supabase.

The database should be relational and designed to prevent unnecessary duplication of information.

The initial database should include the following tables:

### users / profiles

Stores employee profile information.

Suggested fields:

* id
* full\_name
* email
* avatar\_url
* role
* created\_at
* updated\_at

Supabase Auth should manage authentication credentials. Passwords must never be stored manually in the application database.

### workspace

Stores the company workspace.

Suggested fields:

* id
* name
* description
* created\_at

The initial application should support one company workspace.

### boards

Stores individual team boards.

Suggested fields:

* id
* workspace\_id
* name
* description
* created\_by
* created\_at
* updated\_at

### board\_admins

Stores the relationship between boards and their administrators.

Suggested fields:

* board\_id
* user\_id
* assigned\_at

This allows multiple board administrators where necessary.

### board\_templates

Stores reusable board structures.

Suggested fields:

* id
* name
* description
* created\_by
* created\_at

### template\_lists

Stores the predefined lists belonging to each template.

Suggested fields:

* id
* template\_id
* name
* position

### lists

Stores lists belonging to individual boards.

Suggested fields:

* id
* board\_id
* name
* position
* created\_at
* updated\_at

### cards

Stores tasks.

Suggested fields:

* id
* board\_id
* list\_id
* title
* description
* position
* is\_archived
* created\_by
* created\_at
* updated\_at
* archived\_at

The list relationship should be managed so that cards remain associated with the correct board and cannot accidentally be moved to a list belonging to another board.

### card\_assignees

Stores employee assignments.

Suggested fields:

* card\_id
* user\_id
* assigned\_at

### labels

Stores board labels.

Suggested fields:

* id
* board\_id
* name
* color
* created\_at

### card\_labels

Connects cards with labels.

Suggested fields:

* card\_id
* label\_id

### attachments

Stores attachment metadata.

Suggested fields:

* id
* card\_id
* uploaded\_by
* file\_name
* file\_path
* file\_type
* file\_size
* created\_at

### comments

Stores card discussions.

Suggested fields:

* id
* card\_id
* user\_id
* content
* created\_at
* updated\_at

### notifications

Stores in-app notifications.

Suggested fields:

* id
* user\_id
* type
* title
* message
* related\_card\_id
* related\_board\_id
* is\_read
* created\_at

### notification\_preferences

Stores individual notification settings.

Suggested fields:

* user\_id
* notification\_type
* in\_app\_enabled
* email\_enabled

### activity\_log

Stores important actions performed within the application.

Suggested fields:

* id
* user\_id
* board\_id
* card\_id
* action\_type
* action\_description
* created\_at

The activity log should help administrators understand what happened to a card or board over time.

It should not be used as an employee performance measurement system.

All relationships, indexes, constraints, and deletion rules should be designed carefully.

Database migrations should be version-controlled.

## 11\. Real-Time Functionality

The application should support multiple employees working simultaneously.

Changes to boards and cards should be reflected for other users without requiring a page refresh.

Supabase Realtime should be used where appropriate.

Examples include:

* A card moving to another list.
* A card being created.
* A card being archived.
* A new comment appearing.
* A label being updated.

Realtime functionality should be implemented carefully to prevent unnecessary database subscriptions and duplicate updates.

The database remains the source of truth.

## 12\. Security and Data Protection

Although the application is intended for internal company use, security must be treated as a fundamental requirement.

The application should include:

* Authenticated access.
* No public registration.
* Role-based authorization.
* Supabase Row Level Security.
* Protected file storage.
* Server-side validation.
* Secure handling of API keys.
* Input validation.
* Protection against unauthorized data modification.
* Appropriate database backups.

Supabase service-role credentials must never be exposed to the frontend.

Administrative operations should be performed through secure server-side functionality.

The application should also include error handling so that users receive understandable messages when something goes wrong.

## 13\. Development Methodology Using Claude Code

Claude Code should be used as the primary development assistant.

Development should take place inside a dedicated Git repository.

Claude Code should be instructed to work incrementally rather than attempting to generate the entire application in one operation.

The recommended process is as follows.

### Phase 1: Project Initialization

Claude Code should:

1. Create the Next.js application using TypeScript.
2. Configure Tailwind CSS.
3. Configure the UI component library.
4. Set up the project folder structure.
5. Install necessary dependencies.
6. Configure environment variables.
7. Initialize Git.
8. Create the initial application layout.

The codebase should be organized into separate modules for authentication, workspace management, boards, cards, comments, attachments, notifications, and administration.

### Phase 2: Database and Authentication

Claude Code should:

1. Connect the application to Supabase.
2. Create the PostgreSQL schema.
3. Configure relationships and constraints.
4. Create database migrations.
5. Implement Supabase authentication.
6. Implement user profiles.
7. Configure workspace and board roles.
8. Implement Row Level Security policies.
9. Test permissions using accounts with different roles.

Authentication and authorization should be completed before implementing the main task management functionality.

### Phase 3: Workspace and Board Development

Claude Code should implement:

1. The company workspace.
2. Board creation and management.
3. Board administrator assignment.
4. Board overview.
5. Board templates.
6. Template-based list creation.
7. Customizable lists.

The first functional Kanban interface should be developed during this phase.

### Phase 4: Card Development

Claude Code should implement:

1. Card creation.
2. Card editing.
3. Multiple employee assignments.
4. Labels.
5. Attachments.
6. Card detail windows.
7. Drag-and-drop functionality.
8. Archiving and restoration.
9. Card search.

Each feature should be tested before proceeding.

### Phase 5: Collaboration and Notifications

Claude Code should implement:

1. Comments.
2. Comment history.
3. Activity logging.
4. In-app notifications.
5. Email notifications.
6. Notification preferences.
7. Realtime updates.

Email delivery should be tested in a development environment before enabling it for all employees.

### Phase 6: Final Interface and Testing

Claude Code should review the entire application.

Testing should include:

* Workspace administrator permissions.
* Board administrator permissions.
* Viewer permissions.
* Visibility across all boards.
* Card creation and editing.
* Multiple employee assignments.
* List customization.
* Template functionality.
* File uploads and downloads.
* Comments.
* Notifications.
* Archiving and restoration.
* Search.
* Multiple simultaneous users.
* Desktop and mobile responsiveness.

Security testing must verify that users cannot bypass permissions by directly calling APIs or modifying database requests.

### Phase 7: Deployment

After successful testing:

1. Connect the repository to the hosting provider.
2. Configure production environment variables.
3. Deploy the application.
4. Configure the production Supabase project.
5. Configure the application domain.
6. Configure the email provider.
7. Create the initial workspace administrator.
8. Test the production environment.
9. Enable regular database backups.

The application should not be considered ready for company-wide use until authentication, authorization, file security, and backup procedures have been verified.

## 14\. Instructions for Claude Code

Claude Code should follow these development principles throughout the project:

**First: Understand the complete specification.**

Read this document before creating files or implementing functionality.

Do not introduce features that are not included in the specification without a clear reason.

**Second: Work incrementally.**

Implement one development phase at a time.

Do not attempt to build the entire application in a single generation.

**Third: Maintain a consistent architecture.**

Use reusable components, shared validation logic, typed database operations, and clearly separated modules.

Avoid unnecessary duplication.

**Fourth: Prioritize security.**

Never rely exclusively on frontend permissions.

Every protected operation must be authorized on the server and enforced through database security policies.

**Fifth: Test continuously.**

After completing each module, run the relevant tests, fix errors, and verify that previously implemented functionality still works.

**Sixth: Keep documentation updated.**

Maintain a README file containing setup instructions, technology choices, environment variables, database migration instructions, and deployment procedures.

Maintain a development checklist showing completed, ongoing, and pending functionality.

**Seventh: Do not use mock data as a replacement for actual functionality.**

Temporary demo data may be used during interface development, but the final application must be connected to the real database.

**Eighth: Do not make destructive changes without verification.**

Database migrations, deletion operations, and changes affecting existing records must be handled carefully.

## 15\. Final Expected Result

The final product should be a fully functional, private company task management application that provides the essential functionality of Trello without its unnecessary complexity.

An employee should be able to log in, open any company board, view tasks, see assigned colleagues, read discussions, add comments, and receive relevant notifications.

A board administrator should be able to manage the workflow of their assigned boards, including creating cards, assigning employees, managing labels, uploading attachments, customizing lists, and archiving tasks.

A workspace administrator should have complete control over the company environment, employee accounts, board creation, templates, and administrative settings.

The application should provide a consistent experience across all boards, support simultaneous users, retain historical information, and store company data securely.

The priority is to deliver a stable, simple, maintainable, and practical application that employees can use every day.

**The development objective is not to recreate Trello in its entirety. It is to build a simpler company-specific alternative that includes exactly the functionality required by the organization.**

