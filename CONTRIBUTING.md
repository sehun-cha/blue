# Contributing to Blue CLI

Thank you for your interest in contributing to Blue CLI! This document provides guidelines for contributing to the project.

## 🚀 Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- Git
- Basic knowledge of TypeScript and Sui blockchain

### Development Setup

1. **Fork the repository**
   ```bash
   # Fork on GitHub, then clone your fork
   git clone https://github.com/YOUR_USERNAME/blue.git
   cd blue
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Build the project**
   ```bash
   npm run build
   ```

4. **Link for development**
   ```bash
   npm link
   ```

5. **Run tests**
   ```bash
   npm test
   ```

## 📋 How to Contribute

### Reporting Bugs

Before creating bug reports, please check the existing issues to avoid duplicates.

**When filing a bug report, please include:**
- Clear, descriptive title
- Steps to reproduce the issue
- Expected vs actual behavior
- Environment details (OS, Node.js version, etc.)
- Relevant logs or error messages
- Screenshots if applicable

### Suggesting Enhancements

Enhancement suggestions are welcome! Please:
- Use a clear, descriptive title
- Provide detailed description of the proposed feature
- Explain why this enhancement would be useful
- Consider backward compatibility

### Pull Requests

1. **Create a feature branch**
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b bugfix/issue-description
   ```

2. **Make your changes**
   - Follow the coding standards (see below)
   - Add tests for new functionality
   - Update documentation as needed

3. **Test your changes**
   ```bash
   npm test
   npm run build
   ```

4. **Commit your changes**
   ```bash
   git add .
   git commit -m "feat: add new feature description"
   ```

5. **Push and create PR**
   ```bash
   git push origin feature/your-feature-name
   ```

## 📝 Coding Standards

### Code Style

- Use TypeScript for all new code
- Follow existing code formatting (Prettier configuration)
- Use meaningful variable and function names
- Add JSDoc comments for public APIs

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/) format:

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, etc.)
- `refactor`: Code refactoring
- `perf`: Performance improvements
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

**Examples:**
```bash
feat(console): add merge-all command for token consolidation
fix(ptb): resolve Uint8Array type compatibility issue
docs(readme): update installation instructions
```

### Code Organization

- **Commands**: Place CLI commands in `src/commands/`
- **Utilities**: Shared utilities go in `src/utils/`
- **Database**: Database-related code in `src/db/`
- **Sui Integration**: Sui-specific code in `src/sui/`
- **Tests**: Test files alongside source files with `.test.ts` extension

### Testing

- Write unit tests for new functions
- Add integration tests for CLI commands
- Ensure all tests pass before submitting PR
- Aim for good test coverage

## 🏗️ Project Structure

```
blue/
├── src/
│   ├── commands/          # CLI commands
│   │   ├── console/       # Interactive console commands
│   │   └── ...
│   ├── config/            # Configuration management
│   ├── db/                # Database integrations
│   ├── keystore/          # Keystore management
│   ├── sui/               # Sui blockchain integration
│   ├── tx/                # Transaction building
│   ├── utils/             # Shared utilities
│   └── index.ts           # Main entry point
├── configs/               # Configuration examples
├── docs/                  # Documentation
├── tests/                 # Test files
└── ...
```

## 🔍 Areas for Contribution

### High Priority
- **Bug fixes**: Always welcome
- **Documentation improvements**: Help make the project more accessible
- **Test coverage**: Add tests for existing functionality
- **Performance optimizations**: Improve CLI responsiveness

### Feature Areas
- **New console commands**: Extend interactive console functionality
- **Database support**: Add new database backends
- **Sui integrations**: Add support for new Sui features
- **Developer tools**: Improve debugging and development experience

### Good First Issues
Look for issues labeled `good first issue` or `help wanted` in the GitHub repository.

## 🤝 Code Review Process

1. **Automated checks**: All PRs must pass CI/CD checks
2. **Code review**: At least one maintainer review required
3. **Testing**: Ensure all tests pass
4. **Documentation**: Update docs if needed
5. **Merge**: Maintainers will merge approved PRs

## 📞 Getting Help

- **GitHub Issues**: For bugs and feature requests
- **GitHub Discussions**: For questions and general discussion
- **Discord/Telegram**: [Add community links if available]

## 🎯 Development Guidelines

### Adding New Commands

1. Create command file in appropriate directory
2. Follow existing command structure
3. Add comprehensive help text
4. Include input validation
5. Add error handling
6. Write tests
7. Update documentation

### Database Changes

1. Update schema files
2. Add migration scripts if needed
3. Test with all supported databases
4. Update configuration examples

### Sui Integration

1. Follow Sui SDK best practices
2. Handle network errors gracefully
3. Add proper type definitions
4. Test on multiple networks (testnet, mainnet)

## 📄 License

By contributing to Blue CLI, you agree that your contributions will be licensed under the MIT License.

## 🙏 Recognition

Contributors will be recognized in:
- GitHub contributors list
- Release notes for significant contributions
- Special mentions for outstanding contributions

---

Thank you for contributing to Blue CLI! Your efforts help make Sui blockchain development more accessible to everyone.
