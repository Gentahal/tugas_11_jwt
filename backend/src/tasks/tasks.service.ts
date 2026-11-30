import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { Task } from './entities/task.entity';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly tasksRepository: Repository<Task>,
  ) {}

  async findAllByUser(userId: string): Promise<Task[]> {
    return this.tasksRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOneByUser(id: string, userId: string): Promise<Task> {
    const task = await this.tasksRepository.findOne({
      where: { id, userId },
    });
    if (!task) {
      throw new NotFoundException('Tugas tidak ditemukan');
    }
    return task;
  }

  async create(userId: string, createTaskDto: CreateTaskDto): Promise<Task> {
    const task = this.tasksRepository.create({
      title: createTaskDto.title.trim(),
      description: createTaskDto.description?.trim() ?? '',
      status: createTaskDto.status ?? 'todo',
      priority: createTaskDto.priority ?? 'medium',
      userId,
    });
    return this.tasksRepository.save(task);
  }

  async update(
    id: string,
    userId: string,
    updateTaskDto: UpdateTaskDto,
  ): Promise<Task> {
    const task = await this.findOneByUser(id, userId);

    if (updateTaskDto.title !== undefined) {
      task.title = updateTaskDto.title.trim();
    }
    if (updateTaskDto.description !== undefined) {
      task.description = updateTaskDto.description.trim();
    }
    if (updateTaskDto.status !== undefined) {
      task.status = updateTaskDto.status;
    }
    if (updateTaskDto.priority !== undefined) {
      task.priority = updateTaskDto.priority;
    }

    return this.tasksRepository.save(task);
  }

  async remove(id: string, userId: string): Promise<{ message: string }> {
    const task = await this.findOneByUser(id, userId);
    await this.tasksRepository.remove(task);
    return { message: 'Tugas berhasil dihapus' };
  }
}
