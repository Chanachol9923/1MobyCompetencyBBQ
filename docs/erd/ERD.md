# 1Moby competency system — ER diagram

Generated from `prisma/schema.prisma` (53 tables, migrations 0001-0018). There is no KPI table and no peer assessment: both were left out of
scope by the product owner.

```mermaid
erDiagram
    Role |o--o{ User : "roleId"
    User ||--o{ AccessToken : "userId"
    Role ||--o{ RolePermission : "roleId"
    Permission ||--o{ RolePermission : "permissionId"
    Department ||--o{ Division : "departmentId"
    Department |o--o{ Position : "departmentId"
    User |o--o| Employee : "userId"
    JobRole ||--o{ Employee : "jobRoleId"
    Department |o--o{ Employee : "departmentId"
    Division |o--o{ Employee : "divisionId"
    Badge |o--o{ Employee : "featuredBadgeId"
    Position |o--o{ Employee : "positionId"
    Employee |o--o{ Employee : "managerId"
    Position ||--o{ PositionCompetency : "positionId"
    Competency ||--o{ PositionCompetency : "competencyId"
    Competency ||--o{ CompetencyLevel : "competencyId"
    JobRole ||--o{ ExpectedLevel : "jobRoleId"
    Competency ||--o{ ExpectedLevel : "competencyId"
    AssessmentCycle ||--o{ Assessment : "cycleId"
    Employee ||--o{ Assessment : "subjectId"
    Employee ||--o{ Assessment : "reviewerId"
    Assessment ||--o{ AssessmentScore : "assessmentId"
    Competency ||--o{ AssessmentScore : "competencyId"
    Employee ||--o{ IdpGoal : "employeeId"
    Competency ||--o{ IdpGoal : "competencyId"
    Course |o--o{ IdpGoal : "courseId"
    Employee |o--o{ IdpGoal : "createdById"
    IdpGoal ||--o{ GoalEvidence : "goalId"
    Employee ||--o{ CoachingNote : "subjectId"
    Employee ||--o{ CoachingNote : "authorId"
    Competency |o--o{ Course : "competencyId"
    Employee ||--o{ CourseAssignment : "employeeId"
    Course ||--o{ CourseAssignment : "courseId"
    Competency ||--o{ CourseAssignment : "competencyId"
    Course ||--o{ CourseQuestion : "courseId"
    Course ||--o{ CoursePrerequisite : "courseId"
    Course ||--o{ CoursePrerequisite : "requiresCourseId"
    Course ||--o{ Chapter : "courseId"
    Employee ||--o{ Enrollment : "employeeId"
    Course ||--o{ Enrollment : "courseId"
    Enrollment ||--o{ ChapterProgress : "enrollmentId"
    Chapter ||--o{ ChapterProgress : "chapterId"
    Employee ||--o{ TestResult : "employeeId"
    Course ||--o{ TestResult : "courseId"
    LearningPath ||--o{ LearningPathStep : "pathId"
    Course ||--o{ LearningPathStep : "courseId"
    LearningPath ||--o{ PathCompletion : "pathId"
    Employee ||--o{ Certificate : "employeeId"
    Course |o--o{ Certificate : "courseId"
    LearningPath |o--o{ Certificate : "pathId"
    Employee ||--o{ EmployeeBadge : "employeeId"
    Employee ||--o{ BadgePin : "employeeId"
    Badge ||--o{ BadgePin : "badgeId"
    Badge ||--o{ EmployeeBadge : "badgeId"
    Employee ||--o{ PointLedger : "employeeId"
    Employee ||--o{ Redemption : "employeeId"
    Reward ||--o{ Redemption : "rewardId"
    Announcement ||--o{ AnnouncementRead : "announcementId"
    Employee ||--o{ AnnouncementRead : "employeeId"
    Employee |o--o{ Notification : "employeeId"
    User |o--o{ Notification : "userId"
    User ||--o{ ProblemReport : "reporterId"
    User |o--o{ ProblemReport : "resolvedById"
    ProblemReport ||--o{ ProblemClaim : "reportId"
    User ||--o{ ProblemClaim : "userId"
    User |o--o{ ActivityLog : "actorId"
    Competency |o--o{ ShortVideo : "competencyId"
    Course |o--o{ ShortVideo : "courseId"
    ShortVideo ||--o{ ShortView : "shortId"
    Employee ||--o{ ShortView : "employeeId"
    Competency |o--o{ LearningDocument : "competencyId"
    Course |o--o{ LearningDocument : "courseId"
    LearningDocument ||--o{ DocumentRead : "documentId"
    Employee ||--o{ DocumentRead : "employeeId"
    MediaTranscript ||--o{ TranscriptCue : "transcriptId"
    DocumentText ||--o{ DocumentPageText : "documentTextId"
    User ||--o{ AiQuestion : "userId"

    User {
        String id PK
        String email UK
        String name
        String image
        String roleId FK
        UserStatus status
        String passwordHash
        DateTime passwordSetAt
        Boolean mustChangePassword
        Int failedLoginCount
        DateTime lockedUntil
        DateTime lastLoginAt
        DateTime createdAt
        DateTime updatedAt
    }
    AccessToken {
        String id PK
        String userId FK
        AccessTokenPurpose purpose
        String tokenHash UK
        DateTime expiresAt
        DateTime usedAt
        String createdById
        DateTime createdAt
    }
    Role {
        String id PK
        String key UK
        String nameEn
        String nameTh
        String description
        Boolean isSystem
        Int sortOrder
        DateTime createdAt
        DateTime updatedAt
    }
    Permission {
        String id PK
        String key UK
        String nameEn
        String nameTh
        String category
        String descEn
        String descTh
    }
    RolePermission {
        String roleId PK,FK
        String permissionId PK,FK
    }
    Department {
        String id PK
        String name UK
        DateTime createdAt
    }
    Division {
        String id PK
        String name
        String departmentId FK
    }
    Position {
        String id PK
        String name
        String departmentId FK
    }
    JobRole {
        String id PK
        String key UK
        String name UK
        String level
        Int levelRank
        String gradeFrom
        String gradeTo
        Int sortOrder
    }
    Employee {
        String id PK
        String employeeCode UK
        String name
        String prefix
        String firstName
        String lastName
        String nameTh
        String nickname
        String email UK
        String grade
        String businessUnit
        String remark
        Boolean active
        String userId FK,UK
        String jobRoleId FK
        String departmentId FK
        String divisionId FK
        String featuredBadgeId FK
        String positionId FK
        String managerId FK
        DateTime createdAt
        DateTime updatedAt
    }
    Competency {
        String id PK
        String key UK
        CompetencyGroup group
        String nameEn
        String nameTh
        String definitionEn
        String definitionTh
        String subTh
        String_list indicatorsEn
        Int sortOrder
        Boolean defaultFunctional
    }
    PositionCompetency {
        String positionId PK,FK
        String competencyId PK,FK
        DateTime createdAt
    }
    CompetencyLevel {
        String id PK
        String competencyId FK
        Int score
        String labelEn
        String labelTh
        String descTh
        String descEn
        String behaviorTh
        String behaviorEn
    }
    ExpectedLevel {
        String jobRoleId PK,FK
        String competencyId PK,FK
        Int level
    }
    AssessmentCycle {
        String id PK
        String key UK
        String nameEn
        String nameTh
        DateTime startsAt
        DateTime endsAt
        CycleStatus status
        DateTime createdAt
        DateTime updatedAt
    }
    Assessment {
        String id PK
        String cycleId FK
        String subjectId FK
        String reviewerId FK
        AssessmentMode mode
        DateTime submittedAt
        DateTime createdAt
        DateTime updatedAt
    }
    AssessmentScore {
        String assessmentId PK,FK
        String competencyId PK,FK
        Int score
    }
    IdpGoal {
        String id PK
        String employeeId FK
        String competencyId FK
        String courseId FK
        Int fromLevel
        Int toLevel
        DevelopmentActivity activity
        DateTime startDate
        DateTime dueDate
        String remark
        Int manualProgress
        DateTime completedAt
        String createdById FK
        DateTime createdAt
        DateTime updatedAt
    }
    GoalEvidence {
        String id PK
        String goalId FK
        EvidenceKind kind
        String label
        String reference
        DateTime createdAt
    }
    CoachingNote {
        String id PK
        String subjectId FK
        String authorId FK
        String body
        DateTime createdAt
        DateTime updatedAt
    }
    Course {
        String id PK
        String slug UK
        String titleEn
        String titleTh
        String descriptionEn
        String descriptionTh
        CourseCategory category
        String competencyId FK
        Int hours
        String cover
        PublishStatus status
        String_list glossary
        Int level
        DateTime createdAt
        DateTime updatedAt
    }
    CoursePrerequisite {
        String courseId PK,FK
        String requiresCourseId PK,FK
        DateTime createdAt
    }
    CourseAssignment {
        String id PK
        String employeeId FK
        String courseId FK
        String competencyId FK
        Int score
        Int expected
        String cycleId
        DateTime createdAt
        DateTime dueAt
    }
    CourseQuestion {
        String id PK
        String courseId FK
        Int sortOrder
        String stemEn
        String stemTh
        Json options
        Int answerIndex
        String explainEn
        String explainTh
        DateTime createdAt
        DateTime updatedAt
    }
    Chapter {
        String id PK
        String courseId FK
        Int sortOrder
        ChapterKind kind
        String titleEn
        String titleTh
        String summaryEn
        String summaryTh
        String_list bulletsEn
        String_list bulletsTh
        String bodyEn
        String bodyTh
        Int minutes
        Int pages
        String mediaUrl
        Int mediaBytes
    }
    Enrollment {
        String id PK
        String employeeId FK
        String courseId FK
        DateTime startedAt
        DateTime completedAt
    }
    ChapterProgress {
        String enrollmentId PK,FK
        String chapterId PK,FK
        DateTime completedAt
    }
    TestResult {
        String id PK
        String employeeId FK
        String courseId FK
        TestKind kind
        Int score
        DateTime takenAt
    }
    LearningPath {
        String id PK
        String slug UK
        String titleEn
        String titleTh
        String descriptionEn
        String descriptionTh
        String targetLevel
        String audience
        String cover
        PublishStatus status
        String projectTitleEn
        String projectTitleTh
        String projectBriefEn
        String projectBriefTh
        String projectDeliverableEn
        String projectDeliverableTh
        Int projectPoints
    }
    LearningPathStep {
        String id PK
        String pathId FK
        String courseId FK
        Int sortOrder
    }
    PathCompletion {
        String id PK
        String pathId FK
        String employeeId
        String deliverable
        DateTime completedAt
    }
    Certificate {
        String id PK
        String employeeId FK
        String courseId FK
        String pathId FK
        String titleEn
        String titleTh
        Int score
        DateTime issuedAt
        String code UK
    }
    Badge {
        String id PK
        String key UK
        String nameEn
        String nameTh
        String requirementEn
        String requirementTh
        Int points
        String tone
        String source
        Int target
        Boolean perCycle
        Boolean active
    }
    BadgePin {
        String employeeId PK,FK
        Int slot PK
        String badgeId FK
    }
    EmployeeBadge {
        String employeeId PK,FK
        String badgeId PK,FK
        String cycleKey PK
        DateTime earnedAt
    }
    PointLedger {
        String id PK
        String employeeId FK
        Int delta
        String reason
        String refType
        String refId
        DateTime createdAt
    }
    Reward {
        String id PK
        String key UK
        String nameEn
        String nameTh
        Int points
        Int stock
        String image
        String tone
        Boolean active
    }
    Redemption {
        String id PK
        String employeeId FK
        String rewardId FK
        Int points
        RedemptionStatus status
        DateTime createdAt
        DateTime updatedAt
    }
    Announcement {
        String id PK
        String titleEn
        String titleTh
        String bodyEn
        String bodyTh
        AnnouncementAudience audience
        String audienceRef
        NotificationChannel channel
        PublishStatus status
        Boolean pinned
        DateTime publishAt
        DateTime publishedAt
        String createdById
        DateTime createdAt
        DateTime updatedAt
    }
    AnnouncementRead {
        String announcementId PK,FK
        String employeeId PK,FK
        DateTime readAt
    }
    Notification {
        String id PK
        String employeeId FK
        String userId FK
        NotificationKind kind
        NotificationChannel channel
        String titleEn
        String titleTh
        String bodyEn
        String bodyTh
        String href
        DateTime readAt
        DateTime createdAt
    }
    ProblemReport {
        String id PK
        Int number UK
        String reporterId FK
        ProblemCategory category
        String title
        String description
        String pageUrl
        String userAgent
        String_list attachments
        ProblemStatus status
        String resolutionNote
        String_list resolutionImages
        String resolvedById FK
        DateTime resolvedAt
        DateTime createdAt
        DateTime updatedAt
    }
    ProblemClaim {
        String reportId PK,FK
        String userId PK,FK
        DateTime claimedAt
    }
    NotificationRule {
        String id PK
        String key UK
        String nameEn
        String nameTh
        NotificationChannel channel
        Boolean enabled
    }
    ActivityLog {
        String id PK
        String actorId FK
        String actorLabel
        String action
        String targetType
        String targetId
        String targetLabel
        String detail
        DateTime createdAt
    }
    ShortVideo {
        String id PK
        String titleEn
        String titleTh
        String captionEn
        String captionTh
        String videoUrl
        String posterUrl
        Int videoBytes
        Int durationSec
        String competencyId FK
        String courseId FK
        PublishStatus status
        DateTime publishedAt
        String createdById
        DateTime createdAt
        DateTime updatedAt
    }
    ShortView {
        String id PK
        String shortId FK
        String employeeId FK
        DateTime firstSeenAt
        DateTime completedAt
        Boolean liked
    }
    LearningDocument {
        String id PK
        String titleEn
        String titleTh
        String descriptionEn
        String descriptionTh
        String fileUrl
        Int fileBytes
        Int pages
        String competencyId FK
        String courseId FK
        PublishStatus status
        DateTime publishedAt
        String createdById
        DateTime createdAt
        DateTime updatedAt
    }
    DocumentRead {
        String id PK
        String documentId FK
        String employeeId FK
        Int lastPage
        DateTime completedAt
        DateTime updatedAt
    }
    MediaTranscript {
        String id PK
        String mediaUrl UK
        TranscriptStatus status
        String language
        Float durationSec
        Float cursorSec
        Int attempts
        String error
        DateTime lockedUntil
        DateTime correctedAt
        String correctionError
        String summaryTh
        String summaryEn
        String_list keyPointsTh
        String_list keyPointsEn
        String summaryError
        DateTime createdAt
        DateTime updatedAt
        DateTime completedAt
    }
    TranscriptCue {
        String id PK
        String transcriptId FK
        Int startMs
        Int endMs
        String text
        Boolean edited
        String rawText
    }
    DocumentText {
        String id PK
        String fileUrl UK
        TranscriptStatus status
        Int pageCount
        Int cursorPage
        Int attempts
        String error
        DateTime lockedUntil
        DateTime createdAt
        DateTime updatedAt
        DateTime completedAt
    }
    DocumentPageText {
        String id PK
        String documentTextId FK
        Int page
        String text
        String source
    }
    AiQuestion {
        String id PK
        String userId FK
        String courseId
        String question
        String answer
        DateTime createdAt
    }
```
